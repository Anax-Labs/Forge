# Getting started with Forge

Forge is Git-style version control whose history and signatures are recorded on
Solana. It currently runs on **devnet**, so the SOL it uses is free test SOL.

## Just browse

Open <https://forge-web-wheat-beta.vercel.app> and pick a repository. No wallet or
install is needed. "History verified" means your browser recomputed the history and
it matched the chain.

## Create a repository

You need Git. Install the CLI from the
[latest release](https://github.com/Anax-Labs/Forge/releases):

```bash
# 1. Download Forge (Linux x86_64)
NAME=forge-v0.1.0-beta.1-x86_64-unknown-linux-gnu
# On a Mac with Apple silicon, use this name instead:
# NAME=forge-v0.1.0-beta.1-aarch64-apple-darwin
curl -fLO --retry 5 https://github.com/Anax-Labs/Forge/releases/download/v0.1.0-beta.1/$NAME.tar.gz
tar -xzf $NAME.tar.gz
export PATH="$PWD/$NAME:$PATH"          # for this terminal only

# 2. Create a project
forge init my-project --name my-project
cd my-project
```

`forge init` creates a wallet for the project in `.forge/id.json`. It is your
identity and owns the repository: back it up and never share it.

`--name` sets the repository's onchain name: up to 32 ASCII characters, no spaces.
Without it the name is `forge`. Choose it before the first push.

```bash
# 3. Commit
echo "# My project" > README.md
forge add .                             # or name files and folders
forge commit -m "Initial commit"

# 4. Find your wallet address and fund it (0.1 SOL is plenty to start)
forge verify                            # the address is the text after "author="
# paste it into https://faucet.solana.com and choose devnet

# 5. Push
forge push
forge verify                            # prints VERIFIED
```

The push prints the repository address. View it at
`https://forge-web-wheat-beta.vercel.app/repo/<address>`.

The CLI uses Solana devnet. Set `FORGE_RPC` to use another RPC server.

Creating a repository with two commits cost about 0.0039 SOL on devnet.

### Build from source instead

For other systems, install Rust through rustup, then:

```bash
git clone https://github.com/Anax-Labs/Forge.git
cd Forge
cargo build --release -p forge
export PATH="$PWD/target/release:$PATH"
cd ..
```

## Everyday commands

| Command | Purpose |
|---|---|
| `forge status` | Local changes and whether you match the chain |
| `forge log` | Commit history |
| `forge push` / `forge pull` | Sync with the chain |
| `forge branch <name>`, `forge checkout <ref>` | Branches |
| `forge permissions set <wallet> writer` | Grant a role: reader, writer, maintainer, admin |

## Current limits

- **Cloning works only where the files are stored.** To let anyone clone,
  set `FORGE_PINATA_JWT` (a Pinata API token) or `FORGE_IPFS_API` (a Kubo node)
  before `forge push`. This makes the files public. Otherwise, clone on the author's computer with
  `FORGE_STORAGE=/path/to/my-project/.forge forge clone <address> <folder>`.
- **Commits are public and permanent on devnet** as hashes and wallet addresses.
