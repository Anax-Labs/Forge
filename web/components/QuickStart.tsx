import { CopyButton } from "@/components/ui";
import { SOURCE_URL } from "@/lib/config";

const RELEASE = "v0.1.0-beta.1";

const INSTALL = `NAME=forge-${RELEASE}-x86_64-unknown-linux-gnu
# Mac with Apple silicon:
# NAME=forge-${RELEASE}-aarch64-apple-darwin
curl -fLO --retry 5 ${SOURCE_URL}/releases/download/${RELEASE}/$NAME.tar.gz
tar -xzf $NAME.tar.gz
export PATH="$PWD/$NAME:$PATH"`;

const USE = `forge init my-project --name my-project
cd my-project
echo "# My project" > README.md
forge add .
forge commit -m "Initial commit"
forge verify
# fund the address after "author=" at
# https://faucet.solana.com (devnet), then:
forge push
forge verify`;

function Terminal({ title, text }: { title: string; text: string }) {
  return (
    <div className="terminal">
      <div className="terminal-bar"><span>{title}</span><CopyButton text={text} label="copy" /></div>
      <pre>{text}</pre>
    </div>
  );
}

export function QuickStart() {
  return (
    <div className="card">
      <h3>
        Start in a few commands
        <a className="more" href={`${SOURCE_URL}/blob/main/docs/getting-started.md`} target="_blank" rel="noreferrer">Full guide ↗</a>
      </h3>
      <div className="grid g2">
        <Terminal title="1. Download the CLI (needs Git)" text={INSTALL} />
        <Terminal title="2. Create and push a repository" text={USE} />
      </div>
    </div>
  );
}
