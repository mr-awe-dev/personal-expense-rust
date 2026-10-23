FROM alpine:3.21

ARG AGE_VERSION=1.2.1

RUN apk add --no-cache bash postgresql17-client rclone coreutils curl tar \
 && mkdir -p /tmp/age \
 && curl -fsSL "https://github.com/FiloSottile/age/releases/download/v${AGE_VERSION}/age-v${AGE_VERSION}-linux-amd64.tar.gz" \
    | tar -xz -C /tmp/age --strip-components=1 \
 && install -m 0755 /tmp/age/age /tmp/age/age-keygen /usr/local/bin/ \
 && rm -rf /tmp/age

COPY scripts/backup.sh /scripts/backup.sh
COPY scripts/restore.sh /scripts/restore.sh
COPY scripts/backup-loop.sh /scripts/backup-loop.sh
RUN chmod +x /scripts/*.sh

ENV BACKUP_DIR=/backups
WORKDIR /backups
ENTRYPOINT ["/bin/sh", "/scripts/backup-loop.sh"]