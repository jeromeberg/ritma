FROM alpine:3.21
RUN apk add --no-cache radicale
RUN printf 'ada:secret\n' > /etc/radicale-users
CMD ["radicale", "--config", "", "--server-hosts", "0.0.0.0:5232", "--auth-type", "htpasswd", "--auth-htpasswd-filename", "/etc/radicale-users", "--auth-htpasswd-encryption", "plain", "--storage-filesystem-folder", "/tmp/calendars", "--auth-delay", "0"]
