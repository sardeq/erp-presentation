# Host Save the Company online

When the game runs on a public server, it no longer needs the laptop or the Cloudflare tunnel. The presenter opens a private link. The projector shows a QR code. Each team scans it on one phone and picks a department. All four teams play in the same room at once.

## How it is configured

| Variable | Purpose | Default |
|---|---|---|
| `HOST` | Interface to listen on. Hosts need `0.0.0.0`. | `127.0.0.1` |
| `PORT` | Port. Most hosts set it for you. | `4173` |
| `HOST_KEY` | Presenter secret (16+ characters). Set this on a host so the presenter link survives restarts. | random, saved in the state file |
| `PUBLIC_URL` | Address phones scan, e.g. `https://game.example.com`. Optional: if blank, the server uses the address the presenter opened the console from. On Render, `RENDER_EXTERNAL_URL` is used automatically. | — |
| `GAME_DATA` | Folder for `state.json`. | `./local-session` |

Health check: `GET /healthz`.

**Run one instance only.** The room lives in a single process. If you run several replicas, phones will see different rooms.

**Keep the repository private.** `scenario.mjs` contains the answers. `.gitignore` already keeps `PRIVATE-ANSWER-KEY.md` out of git.

## Option A: Render (free, no command line)

1. Push this folder to a **private** GitHub repository.
2. In Render, choose **New → Blueprint** and select the repository. `render.yaml` sets everything up.
3. When the deploy finishes, open **Environment** and copy the `HOST_KEY` value.
4. Open `https://<your-service>.onrender.com/host#<HOST_KEY>` on the presenter laptop.
5. Choose **Create room** and leave **Public address** blank. Then choose **Open projector**. The QR points at your Render address.

Notes about the free plan:
- The service goes to sleep after about 15 minutes with no traffic, and its disk is wiped when it does. Open the presenter link 2–3 minutes before class to wake it, then create the room. Polling phones keep it awake during play.
- A redeploy or restart also clears the room. Don't redeploy during a session.
- To keep the room across restarts, upgrade to a paid instance, add a disk mounted at `/data`, and set `GAME_DATA=/data`.

## Option B: Any Docker host (Fly.io, Railway, a VPS…)

```bash
docker build -t save-the-company .
docker run -d --name stc -p 8080:8080 -v stc-data:/data \
  -e HOST_KEY="$(openssl rand -hex 24)" save-the-company
docker logs stc          # shows the presenter link (key masked); use the HOST_KEY you set
```

Put the container behind HTTPS (Caddy, nginx, or the platform's proxy). Phone cameras open the QR link more reliably over HTTPS. If the proxy does not forward `X-Forwarded-Host` and `X-Forwarded-Proto`, set `PUBLIC_URL`.

## Laptop mode still works

`node server.mjs` with no variables behaves as before (loopback only). You can still paste a tunnel address into **Public address**, and any `http(s)` address is accepted now.
