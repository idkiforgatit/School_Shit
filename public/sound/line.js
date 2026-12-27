// The way of voices, in a worker: from the sound thread to the server and back, past the page, which is busy drawing the school.
// Without a line of its own the page passes them on over the line it has.
let to; // { url, key }
let socket;
let retry;
let tries = 0;
let heard = 0; // when the server last said something
let got = 0; // how much has come over this line
const ears = new Map();

function connect() {
  clearTimeout(retry);
  const old = socket;
  socket = undefined;
  old?.close();
  if (!to) return;
  const mine = (socket = new WebSocket(to.url));
  mine.binaryType = "arraybuffer";
  got = 0;
  mine.onopen = () => {
    heard = performance.now();
    mine.send(JSON.stringify({ voice: to.key }));
  };
  mine.onmessage = ({ data }) => {
    heard = performance.now();
    got += data.length ?? data.byteLength;
    if (typeof data === "string") return void (tries = 0);
    const ear = ears.get(new Uint8Array(data, 0, 1)[0]);
    if (!ear) return postMessage({ heard: data }, [data]); // new here: the page makes one
    const packet = data.slice(1);
    ear.postMessage(packet, [packet]);
  };
  mine.onclose = () => {
    if (socket !== mine) return;
    socket = undefined;
    retry = setTimeout(connect, Math.min(15_000, 500 * 2 ** tries++));
  };
}

// Another network can leave a line hanging: then it is broken, whatever it says itself
setInterval(() => {
  if (socket?.readyState !== 1) return;
  if (performance.now() - heard > 3500) return connect();
  socket.send(JSON.stringify({ ping: 1, got }));
}, 1000);

function speak({ data }) {
  if (socket?.readyState !== 1) return postMessage({ packet: data }, [data.buffer]);
  if (socket.bufferedAmount < 1500) socket.send(data);
}

onmessage = ({ data }) => {
  if (data.mouth) data.mouth.onmessage = speak;
  else if (data.ear) ears.set(data.id, data.ear);
  else if (data.gone) ears.delete(data.gone);
  else {
    to = data.to;
    tries = 0;
    connect();
  }
};
