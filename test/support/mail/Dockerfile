FROM alpine:3.21
RUN apk add --no-cache dovecot openssl py3-aiosmtpd \
  && openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=localhost -keyout /etc/key.pem -out /etc/cert.pem 2>/dev/null \
  && chmod 644 /etc/key.pem
COPY dovecot.conf /etc/dovecot/dovecot.conf
COPY smtp.py start.sh /
CMD ["sh", "/start.sh"]
