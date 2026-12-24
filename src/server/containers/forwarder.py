import asyncio, ipaddress, json, socket, subprocess, sys

CONNECT_SECONDS = 10
CHUNK_BYTES = 16384
PLUGIN_BUFFER_BYTES = 32768
REMOTE_BUFFER_BYTES = 262144
MAX_CONNECTIONS = 64
open_connections = 0
lookups = asyncio.Semaphore(8)


async def resolve(host):
    async with lookups:
        process = await asyncio.create_subprocess_exec("getent", "-s", "hosts:dns", "ahostsv4", host, stdout=subprocess.PIPE)
        output, _ = await process.communicate()
    addresses = dict.fromkeys(line.split()[0] for line in output.decode().splitlines())
    return [address for address in addresses if ipaddress.ip_address(address).is_global]


def limited_socket(receive_bytes):
    limited = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    limited.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, receive_bytes)
    limited.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, PLUGIN_BUFFER_BYTES)
    limited.setblocking(False)
    return limited


async def open_remote(address, port):
    remote = limited_socket(REMOTE_BUFFER_BYTES)
    try:
        await asyncio.get_running_loop().sock_connect(remote, (address, port))
        return await asyncio.open_connection(sock=remote, limit=CHUNK_BYTES)
    except BaseException:
        remote.close()
        raise


def listen_on(address, port):
    listening = limited_socket(PLUGIN_BUFFER_BYTES)
    listening.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    listening.bind((address, port))
    return listening


async def connect(host, port):
    for address in await resolve(host):
        try:
            return await asyncio.wait_for(open_remote(address, port), CONNECT_SECONDS)
        except (OSError, asyncio.TimeoutError):
            pass
    return None


async def copy(reader, writer):
    try:
        while chunk := await reader.read(CHUNK_BYTES):
            writer.write(chunk)
            await writer.drain()
        writer.write_eof()
    except OSError:
        writer.close()


def forward_to(host, port):
    async def forward(reader, writer):
        global open_connections
        if open_connections >= MAX_CONNECTIONS:
            return writer.transport.abort()
        open_connections += 1
        writer.transport.set_write_buffer_limits(high=CHUNK_BYTES)
        remote = None
        try:
            remote = await connect(host, port)
            if remote:
                remote[1].transport.set_write_buffer_limits(high=CHUNK_BYTES)
                await asyncio.gather(copy(reader, remote[1]), copy(remote[0], writer))
        finally:
            open_connections -= 1
            writer.close()
            if remote:
                remote[1].close()

    return forward


async def main():
    asyncio.get_running_loop().set_exception_handler(lambda loop, context: None)
    for address, host, port in json.loads(sys.argv[1]):
        await asyncio.start_server(forward_to(host, port), sock=listen_on(address, port), limit=CHUNK_BYTES)
    print("ready", flush=True)
    await asyncio.Event().wait()


asyncio.run(main())
