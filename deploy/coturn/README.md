# TURN relay for Vesper

An optional [coturn](https://github.com/coturn/coturn) relay that lets people hide their IP address from the stranger they match with. It runs as its own stack on the OCI host. Vesper works without it.

The relay can see both peers' IP addresses, but messages stay end-to-end encrypted.

## 1. DNS and firewall

Point `turn.<your-domain>` at the host's public IPv4 address. Do not add an `AAAA` record: this setup is IPv4 only.

Open these ports in both the OCI security rules and the host firewall:

| Port | Protocol | Use |
| --- | --- | --- |
| 3478 | UDP, TCP | TURN |
| 5349 | TCP | TURN over TLS |
| 49152-50151 | UDP | Relayed traffic |

coturn always lets clients relay to its own address, so without this rule anyone with a credential can send UDP to services on the host, bypassing the OCI security rules. Add it with the host's **private** IP, and persist it the way the host persists its other rules:

```sh
sudo iptables -I OUTPUT -d <PRIVATE_IP> -p udp --sport 49152:50151 -m owner --uid-owner 65534 \
  -m multiport ! --dports 49152:50151 -j REJECT
```

## 2. Configure and start coturn

Copy this directory to the host (for example `/opt/vesper-turn`), then run in it:

```sh
openssl rand -hex 32   # <SECRET>: save it, step 3 needs the same value
cp turnserver.conf.example turnserver.conf
# Edit turnserver.conf and replace every <...>
mkdir -p certs
```

Put a publicly trusted certificate for the TURN hostname in `certs/fullchain.pem` and `certs/privkey.pem`. Browsers reject self-signed ones. coturn runs as uid 65534 and must be able to read all three files:

```sh
sudo chown -R 65534:65534 turnserver.conf certs
sudo chmod 600 turnserver.conf certs/privkey.pem
docker compose up -d
```

After each certificate renewal, copy the new files in, repeat the `chown`, and run `docker compose restart`. A restart drops relayed chats that are in progress.

coturn logs client IPs, so logging is off. If it does not start, follow the comment at the end of `turnserver.conf` to see why, then turn logging off again.

## 3. Turn it on in Vesper

Do this only once coturn is running:

```sh
gh variable set TURN_URL --repo pungoyal/vesper --env oracle-cloud \
  --body "turn:turn.<your-domain>:3478?transport=udp,turn:turn.<your-domain>:3478?transport=tcp,turns:turn.<your-domain>:5349?transport=tcp"
gh secret set TURN_STATIC_AUTH_SECRET --repo pungoyal/vesper --env oracle-cloud
gh workflow run ci.yml --repo pungoyal/vesper
```

Set both or neither. With only one, or a secret under 32 characters, Vesper refuses to start and the deploy rolls back.

## 4. Verify

- `curl -fsS https://<vesper-host>/ice` lists the TURN URLs with a `username` that starts with a timestamp two hours ahead.
- The landing page shows the *TURN IP relay* switch. With it on, a chat's connection details read *TURN Relay (IP Hidden)*.
- Try it from mobile data as well as home Wi-Fi.

To turn the relay off, delete `TURN_URL` and `TURN_STATIC_AUTH_SECRET` and re-run the workflow.
