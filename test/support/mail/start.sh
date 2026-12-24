mkdir -p /tmp/mail && chown mail:mail /tmp/mail
su -s /bin/sh mail -c 'python3 /smtp.py' &
exec dovecot -F
