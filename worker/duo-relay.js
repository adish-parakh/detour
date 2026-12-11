// The relay for head-to-head online play: a Cloudflare Worker that passes messages between the
// two devices of a room when they can't link to each other directly (school and office networks
// often block that). It is ordinary secure web traffic on port 443.
//
// One room is one Durable Object holding at most two WebSockets, a host and a guest. Whatever one
// sends, the other receives, unread. The relay's own notes to a device are JSON with a "_" key:
//   {"_":"ready"}            the socket has its place in the room
//   {"_":"peer","on":true}   to the host: the guest arrived (false: the guest left)
//   {"_":"end"}              to the guest: the host left, and the socket is about to close
// A socket that can't have a place is closed with a code: 4001 the room already has a host,
// 4003 it already has a guest, 4004 there is no such room, 4005 the host left.
//
// Deploy:  npx wrangler deploy -c duo-relay.toml
// Optional plain variable: ALLOW (comma-separated extra origins)

const ORIGINS = ['https://more-minotaur.github.io', 'https://adish-parakh.github.io', 'http://localhost:8765', 'http://127.0.0.1:8765'];
const MAX_MESSAGE = 1000000; // characters; a board's HTML or one picture of a canvas is far smaller

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = /^\/room\/([a-z0-9-]{6,80})$/i.exec(url.pathname);
    if (!m) return new Response('Detour relay', { status: 404 });
    const allowed = ORIGINS.concat(String(env.ALLOW || '').split(',').map((s) => s.trim()).filter(Boolean));
    if (!allowed.includes(request.headers.get('Origin'))) return new Response('forbidden', { status: 403 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1].toLowerCase())).fetch(request);
  },
};

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    // Keep-alives are answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  others(role, except) {
    return this.ctx.getWebSockets(role).filter((s) => s !== except && s.readyState === 1);
  }

  async fetch(request) {
    const role = new URL(request.url).searchParams.get('role') === 'host' ? 'host' : 'guest';
    const [client, server] = Object.values(new WebSocketPair());
    const hosts = this.others('host'), guests = this.others('guest');
    const refuse = role === 'host' ? (hosts.length ? [4001, 'taken'] : null)
      : !hosts.length ? [4004, 'no room'] : guests.length ? [4003, 'full'] : null;
    if (refuse) {
      server.accept();
      server.close(refuse[0], refuse[1]);
      return new Response(null, { status: 101, webSocket: client });
    }
    this.ctx.acceptWebSocket(server, [role]);
    server.send('{"_":"ready"}');
    if (role === 'guest') hosts.forEach((h) => h.send('{"_":"peer","on":true}'));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    if (typeof message !== 'string' || message.length > MAX_MESSAGE) return;
    const role = this.ctx.getTags(ws)[0];
    for (const other of this.others(role === 'host' ? 'guest' : 'host')) {
      try { other.send(message); } catch { /* it is closing; its own close event tidies up */ }
    }
  }

  gone(ws) {
    const role = this.ctx.getTags(ws)[0];
    if (role === 'host') {
      // A room is its host's game, so it ends with them. The note goes first because a close
      // made from inside another socket's close can reach the guest late.
      if (!this.others('host', ws).length) {
        this.others('guest').forEach((g) => { try { g.send('{"_":"end"}'); g.close(4005, 'host left'); } catch { /* already closed */ } });
      }
    } else {
      this.others('host').forEach((h) => { try { h.send('{"_":"peer","on":false}'); } catch { /* already closed */ } });
    }
  }

  webSocketClose(ws, code) {
    this.gone(ws);
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
  }

  webSocketError(ws) {
    this.gone(ws);
  }
}
