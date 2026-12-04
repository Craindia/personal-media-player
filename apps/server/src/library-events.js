export function createLibraryEvents() {
  const clients = new Set();

  function subscribe(req, res) {
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    clients.add(res);
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 20_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      clients.delete(res);
    });
  }

  return {
    subscribe,
    publish() {
      for (const client of clients) client.write('event: library-change\ndata: {}\n\n');
    },
    close() {
      for (const client of clients) client.end();
    },
  };
}
