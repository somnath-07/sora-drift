# Sora Drift

An anime skateboarding game that runs in the browser: **[play it here](https://somnath-07.github.io/sora-drift/)**

| key | |
| --- | --- |
| ← → | steer |
| ↑ | speed up |
| Space | slide in corners |
| J | jump |
| Esc | pause |
| E or Shift | surge, on the Sky circuit with a full ring |
| hold J | fly, on the Sky circuit with a full ring |

On a phone the buttons are on the screen. If a wheel crosses the white line, you fall.

To run it on your own computer, serve this folder with any web server and open `index.html`. There is nothing to build.

## Ride with friends

Press **Ride with friends** and send the invite link. Up to three people can race together.

The players' browsers talk to each other directly (WebRTC), so there is no game server in between. Directly connected players' browsers can see each other's IP address. The browsers find each other through free public services: the [PeerJS](https://peerjs.com) server, the public MQTT servers of [EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) and [ThingsBoard TBMQ](https://thingsboard.io/docs/mqtt-broker/installation/live-demo/), and the STUN servers of Google and Cloudflare. If a network blocks direct connections, the race goes encrypted through the MQTT servers, with a higher ping.

## Credits

- 3D engine: [three.js](https://threejs.org) r170, MIT licence.
- Skaters: bodies and skins from [MakeHuman](https://static.makehumancommunity.org) and its asset packs, CC0. Heads and hair from the CC0 sample avatars of [VRoid Studio](https://opengameart.org/content/vroid-studio-cc0-models), reworked. Clothes were made for this game.
- Vehicles: models by Mint, [mint.gg](https://mint.gg/free-3d-models), CC0.
- Asphalt and rock pictures: [Poly Haven](https://polyhaven.com), CC0, by eye-candy.xyz, Rob Tuytel and Amal Kumar.
- Fonts: Dela Gothic One and M PLUS Rounded 1c, from Google Fonts, Open Font License.
