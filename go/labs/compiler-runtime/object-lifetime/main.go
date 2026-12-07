package main

import (
	"fmt"
	"runtime"
	"runtime/debug"
	"runtime/metrics"
	"unsafe"
)

type Entry struct {
	next *Entry
	tag  [32]byte
}

var current *Entry

//go:noinline
func newEntry(next *Entry) *Entry {
	return &Entry{next: next}
}

const entries = 32768

var samples = []metrics.Sample{
	{Name: "/gc/heap/allocs-by-size:bytes"},
	{Name: "/gc/heap/frees-by-size:bytes"},
	{Name: "/gc/heap/live:bytes"},
	{Name: "/memory/classes/heap/free:bytes"},
	{Name: "/memory/classes/heap/released:bytes"},
}

func count48(value metrics.Value) uint64 {
	histogram := value.Float64Histogram()
	for i, count := range histogram.Counts {
		if histogram.Buckets[i] <= 48 && 48 < histogram.Buckets[i+1] {
			if histogram.Buckets[i] != 33 || histogram.Buckets[i+1] != 49 {
				panic("unexpected boundaries for 48-byte allocation class")
			}
			return count
		}
	}
	panic("48-byte allocation class not found")
}

func snapshot(label string) {
	metrics.Read(samples)
	fmt.Printf("%s %d %d %d %d %d\n", label,
		count48(samples[0].Value), count48(samples[1].Value),
		samples[2].Value.Uint64(), samples[3].Value.Uint64(), samples[4].Value.Uint64())
}

func main() {
	fmt.Printf("%s %s/%s sizeof(Entry)=%d entries=%d\n",
		runtime.Version(), runtime.GOOS, runtime.GOARCH, unsafe.Sizeof(Entry{}), entries)
	fmt.Println("stage allocs_33_49 frees_33_49 live_B free_B released_B")
	runtime.GC()
	snapshot("baseline")

	for range entries {
		current = newEntry(current)
	}
	runtime.GC()
	snapshot("held")

	current = nil
	runtime.GC()
	snapshot("dropped")

	debug.FreeOSMemory()
	snapshot("scavenged")
}
