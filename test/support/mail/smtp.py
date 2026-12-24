import asyncio
import ssl
import subprocess

from aiosmtpd.controller import Controller
from aiosmtpd.smtp import AuthResult


class Delivery:
    async def handle_DATA(self, server, session, envelope):
        for recipient in envelope.rcpt_tos:
            if recipient.startswith("refused@"):
                return "550 No such user"
            subprocess.run(["/usr/libexec/dovecot/dovecot-lda", "-d", recipient], input=envelope.content, check=True)
        return "250 OK"


def check(server, session, envelope, mechanism, data):
    return AuthResult(success=data.password == b"secret")


tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
tls.load_cert_chain("/etc/cert.pem", "/etc/key.pem")
Controller(Delivery(), hostname="0.0.0.0", port=465, ssl_context=tls, authenticator=check, auth_required=True, auth_require_tls=False).start()
asyncio.new_event_loop().run_forever()
