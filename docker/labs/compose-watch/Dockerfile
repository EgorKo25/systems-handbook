ARG BASE_IMAGE=alpine:latest
FROM ${BASE_IMAGE}
WORKDIR /app
COPY settings.txt start.sh ./
ENTRYPOINT ["/bin/sh", "/app/start.sh"]
