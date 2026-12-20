import { CopyButton } from "@/components/ui";
import { SOURCE_URL } from "@/lib/config";

const INSTALL = `git clone ${SOURCE_URL}.git
cd Forge && cargo build -p forge
export PATH="$PWD/target/debug:$PATH"
cd ..`;

const USE = `forge init my-project --name my-project
cd my-project
# fund .forge/id.json with devnet SOL first
echo "# My project" > README.md
forge add .
forge commit -m "Initial commit"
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
        <Terminal title="1. Build the CLI (needs Git and Rust)" text={INSTALL} />
        <Terminal title="2. Create and push a repository" text={USE} />
      </div>
    </div>
  );
}
