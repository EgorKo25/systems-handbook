(() => {
  'use strict';

  const element = id => document.getElementById('lesson-cpu-' + id);
  const step = element('step');
  const reset = element('reset');
  const status = element('status');
  const r0 = element('r0');
  const memory = element('memory');
  const cpu = globalThis.CPUStudio;
  let program;
  let machine;

  const hex = value => value.toString(16).toUpperCase();

  function renderState(message) {
    r0.textContent = '0x' + hex(machine.registers[0]);
    memory.textContent = Array.from(machine.memory.subarray(0x80, 0x84),
      value => hex(value).padStart(2, '0')).join(' ');
    status.textContent = 'Шаг ' + machine.steps + ' · ' + message;
    step.textContent = 'Следующий шаг';
    // Keep the focused control in place after HALT so Tab can reach reset.
    step.setAttribute('aria-disabled', String(machine.halted || Boolean(machine.fault)));
  }

  if (!cpu) {
    status.textContent = 'Движок CPU Studio не загрузился.';
    return;
  }

  step.addEventListener('click', () => {
    if (!machine) {
      try {
        const config = cpu.defaults();
        program = cpu.assemble(element('source').textContent, config);
        const firstMachine = new cpu.Machine(config);
        firstMachine.load(program);
        machine = firstMachine;
        reset.disabled = false;
      } catch (error) {
        status.textContent = 'Ошибка сборки. ' + error.message;
        return;
      }
    }
    if (machine.halted || machine.fault) return;

    const result = machine.step();
    renderState(result.message + '.');
  });

  reset.addEventListener('click', () => {
    machine.load(program);
    renderState('Программа возвращена к началу.');
    step.textContent = 'Выполнить первый шаг';
    step.focus();
  });

  step.disabled = false;
})();
