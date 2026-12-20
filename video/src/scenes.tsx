/** One component per narrated line in script.ts. Each gets its length in frames as `f`. */
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Centered, Cursor, Glow, Stamp, Words, useProgress, useSpring } from "./motion";
import { Bubble, Card, Logo, Receipt, Screen, Terminal, type Line } from "./parts";
import { C, MONO, PAINTS } from "./theme";

type Scene = (props: { f: number }) => React.ReactNode;
const H1 = { fontSize: 132, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 0.92 } as const;
const H2 = { fontSize: 88, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1 } as const;

const Hook: Scene = ({ f }) => {
  const big = useProgress(f * 0.62, 18);
  return (
    <>
      <Glow colors={[C.sky, C.mint, C.bubble]} />
      <AbsoluteFill style={{ padding: "110px 220px", display: "flex", flexDirection: "column", gap: 34, opacity: 1 - big * 0.85, transform: `scale(${1 - big * 0.06})` }}>
        <Bubble who="Research agent" start={4}>I need live weather for Chennai.</Bubble>
        <Bubble who="weather API" start={f * 0.22} mine color={C.cta}><b>402 Payment Required</b> · 0.01 USDC</Bubble>
        <Bubble who="Research agent" start={f * 0.42}>Okay… who pays?</Bubble>
      </AbsoluteFill>
      {big > 0 && <Centered><div style={{ ...H1, fontSize: 190, opacity: big, transform: `scale(${0.8 + big * 0.2})` }}>Who pays?</div></Centered>}
    </>
  );
};

const Problem: Scene = ({ f }) => {
  const frame = useCurrentFrame();
  const drain = interpolate(frame, [f * 0.45, f * 0.9], [5000, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const risks = ["It loops", "Prompt injection", "Leaked key"];
  return (
    <>
      <Glow colors={["#5a1b14", "#3b1035", C.ink]} dark />
      <AbsoluteFill style={{ padding: "120px 160px", color: C.paper }}>
        <div style={{ ...H2, fontSize: 100 }}><Words text="Today: hand it a funded key." start={4} /></div>
        <div style={{ display: "flex", gap: 22, marginTop: 50 }}>
          {risks.map((r, i) => {
            const s = useSpring(f * 0.2 + i * 10, { damping: 12, stiffness: 220 });
            return <span key={r} style={{ fontSize: 42, fontWeight: 600, padding: "14px 30px", borderRadius: 99, border: `3px solid ${C.paper}`, transform: `scale(${s})`, opacity: s }}>{r}</span>;
          })}
        </div>
        <div style={{ marginTop: 90, fontFamily: MONO, fontSize: 30, opacity: 0.7 }}>Agent wallet balance</div>
        <div style={{ fontSize: 210, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1, color: drain < 4999 ? "#ff6b5e" : C.paper, fontVariantNumeric: "tabular-nums" }}>
          {drain.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span style={{ fontSize: 80 }}>USDC</span>
        </div>
      </AbsoluteFill>
    </>
  );
};

const Reveal: Scene = ({ f }) => {
  const frame = useCurrentFrame();
  const coin = useSpring(6, { damping: 10, stiffness: 120 });
  const word = useProgress(18, 20);
  return (
    <>
      <Glow colors={[C.cta, C.sky, C.mint]} />
      <Centered style={{ flexDirection: "column", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36, transform: `scale(${0.9 + coin * 0.1})` }}>
          <div style={{ transform: `translateY(${(1 - coin) * -260}px) rotate(${(1 - coin) * -40}deg)` }}><Logo size={170} /></div>
          <span style={{ ...H1, fontSize: 150, clipPath: `inset(0 ${100 - word * 100}% 0 0)` }}>AgentAllowance</span>
        </div>
        <div style={{ fontSize: 62, fontWeight: 600 }}>
          {frame > f * 0.35 && <Words text="Give your agent an allowance." start={f * 0.35} />}
          <br />
          {frame > f * 0.55 && <span style={{ color: C.copy }}><Words text="Not your wallet." start={f * 0.55} /></span>}
        </div>
      </Centered>
    </>
  );
};

function Chip({ text, color, at }: { text: string; color: string; at: number }) {
  const s = useProgress(at, 14);
  return (
    <span style={{ position: "relative", display: "inline-block", padding: "0 0.24em", whiteSpace: "nowrap" }}>
      <span style={{ position: "absolute", inset: "0.06em 0", borderRadius: "0.28em", border: `4px solid ${C.ink}`, background: color, transform: `scaleX(${s})`, transformOrigin: "left" }} />
      <span style={{ position: "relative" }}>{text}</span>
    </span>
  );
}

const Policy: Scene = ({ f }) => {
  const at = (p: number) => f * p;
  return (
    <>
      <AbsoluteFill style={{ background: C.paper }} />
      <AbsoluteFill style={{ padding: "150px 150px", justifyContent: "center" }}>
        <p style={{ margin: 0, fontSize: 96, fontWeight: 600, lineHeight: 1.32, letterSpacing: "-0.025em" }}>
          This agent may spend <Chip text="1 USDC a day" color={C.sky} at={at(0.12)} />, at most <Chip text="0.50 at a time" color={C.tangerine} at={at(0.25)} />, only at <Chip text="two sellers" color={C.mint} at={at(0.38)} />, until <Chip text="Friday" color={C.bubble} at={at(0.5)} />.
        </p>
        <div style={{ marginTop: 60 }}><Stamp text="ENFORCED ON STELLAR" start={at(0.72)} color={C.ink} rotate={-4} size={54} /></div>
      </AbsoluteFill>
    </>
  );
};

const SignIn: Scene = ({ f }) => {
  const zoom = useProgress(0, f * 0.9);
  const wallets = ["Passkey", "Varial", "Albedo", "xBull", "LOBSTR", "Hana", "Rabet"];
  return (
    <>
      <Glow colors={[C.mint, C.sky, C.cta]} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `scale(${1.05 + zoom * 0.25}) translateY(${zoom * 60}px)` }}>
          <Screen name="connect" width={1300} />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ padding: 60, display: "flex", flexDirection: "row", flexWrap: "wrap", alignContent: "flex-end", gap: 18 }}>
        {wallets.map((w, i) => {
          const s = useSpring(f * 0.3 + i * 4, { damping: 12, stiffness: 200 });
          return <span key={w} style={{ fontSize: 38, fontWeight: 600, padding: "12px 28px", borderRadius: 99, border: `3px solid ${C.ink}`, background: i === 0 ? C.cta : C.paper, transform: `translateY(${(1 - s) * 60}px)`, opacity: s }}>{w}</span>;
        })}
      </AbsoluteFill>
    </>
  );
};

const Create: Scene = ({ f }) => {
  const out = useSpring(f * 0.35, { damping: 13, stiffness: 110 });
  return (
    <>
      <Glow colors={[C.tangerine, C.bubble, C.cta]} />
      <AbsoluteFill style={{ alignItems: "flex-start", justifyContent: "center", paddingLeft: 90 }}>
        <div style={{ transform: `scale(${1 - out * 0.08})`, opacity: 1 - out * 0.35 }}><Screen name="new-agent" width={1180} /></div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "flex-end", justifyContent: "center", paddingRight: 110 }}>
        <div style={{ transform: `translateX(${(1 - out) * 500}px) rotate(${-6 + out * 3}deg) perspective(900px) rotateY(${(1 - out) * 70}deg)`, opacity: Math.min(1, out * 1.5) }}>
          <Card title="travel-bot" paint={1} left={2} cap={2} perTx="0.25" expires="7d left" width={680} />
        </div>
      </AbsoluteFill>
      <Cursor path={[[0, 1500, 900], [f * 0.18, 1090, 365], [f * 0.24, 1090, 365, true], [f * 0.6, 1300, 800]]} />
    </>
  );
};

const PAID = (n: number, at: number): Line => ({ at, label: "/news/summary", amount: "0.05", note: `Confirmed ${["f16d2d", "f88888", "9c79a4", "98ebd4", "dfcc9b"][n % 5]}` });

const Pay: Scene = ({ f }) => {
  const step = f / 9;
  const lines: Line[] = [
    { at: step * 1.5, label: "/weather?city=Chennai", amount: "0.01", note: "Confirmed 4a725d" },
    ...[2.5, 3.5, 4.5, 5.5, 6.5].map((k, i) => PAID(i, step * k)),
  ];
  const t = (text: string, color: string) => <span style={{ color }}>{text}</span>;
  return (
    <>
      <Glow colors={[C.sky, C.mint, "#ffffff"]} />
      <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 70 }}>
        <div>
          <div style={{ ...H2, fontSize: 70, marginBottom: 36 }}><Words text="Pays with x402, in USDC." start={4} /></div>
          <Terminal width={980} lines={[
            { at: 6, plain: "$ pnpm agent:demo", text: <>{t("$ ", "#888")}pnpm agent:demo</> },
            ...lines.map((l) => ({ at: l.at, plain: `PAID   ${l.label.padEnd(24)} ${l.amount}`, text: <>{t("PAID   ", "#57d68d")}{l.label.padEnd(24)} {l.amount}</> })),
          ]} />
        </div>
        <Receipt width={560} lines={lines} />
      </AbsoluteFill>
    </>
  );
};

const Blocked: Scene = ({ f }) => {
  const rows = [
    { at: f * 0.05, what: "Premium report", amount: "2.00 USDC", why: "Over the per payment limit" },
    { at: f * 0.33, what: "Unknown seller", amount: "0.01 USDC", why: "Seller not approved" },
    { at: f * 0.6, what: "Stuck in a loop", amount: "× 20 payments", why: "Daily cap reached" },
  ];
  const frame = useCurrentFrame();
  return (
    <>
      <AbsoluteFill style={{ background: C.paper }} />
      <AbsoluteFill style={{ padding: "110px 150px", gap: 46, justifyContent: "center" }}>
        {rows.map((r) => {
          const s = useSpring(r.at, { damping: 16, stiffness: 160 });
          if (frame < r.at) return <div key={r.what} style={{ height: 190 }} />;
          return (
            <div key={r.what} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 190, padding: "0 44px", borderRadius: 34, border: `4px solid ${C.ink}`, background: C.floor, transform: `translateX(${(1 - s) * -120}px)`, opacity: s }}>
              <div>
                <div style={{ fontSize: 64, fontWeight: 700 }}>{r.what}</div>
                <div style={{ fontFamily: MONO, fontSize: 34, color: C.copy, textDecoration: "line-through" }}>{r.amount}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <Stamp text="BLOCKED" start={r.at + 8} size={70} />
                <div style={{ marginTop: 14, fontSize: 34, fontWeight: 600, color: C.blocked }}>{r.why}</div>
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
    </>
  );
};

const Bypass: Scene = ({ f }) => {
  const t = (text: string, color: string) => <span style={{ color }}>{text}</span>;
  return (
    <>
      <Glow colors={["#3a0d0a", "#1a1a1a", "#4a1e00"]} dark />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60 }}>
        <div style={{ ...H2, color: C.paper, fontSize: 80 }}><Words text="Skip every check in our code?" start={4} /></div>
        <Terminal width={1450} start={8} cps={110} lines={[
          { at: 0, plain: "$ pnpm demo:bypass", text: <>{t("$ ", "#888")}pnpm demo:bypass</> },
          { at: f * 0.18, plain: "Submitted 2 USDC with the agent key, straight to the network.", text: <>Submitted 2 USDC with the agent key, straight to the network.</> },
          { at: f * 0.4, plain: "Network result: FAILED, refused by AgentPolicy (PerTxMaxExceeded)", text: <>Network result: {t("FAILED", "#ff6b5e")}, refused by AgentPolicy (PerTxMaxExceeded)</> },
          { at: f * 0.55, plain: "Balance before and after: unchanged   tx 08b446d6", text: <>Balance before and after: {t("unchanged", "#57d68d")}   tx 08b446d6</> },
        ]} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "flex-end", justifyContent: "flex-end", padding: 90 }}>
        <Stamp text="REFUSED BY STELLAR" start={f * 0.62} size={66} />
      </AbsoluteFill>
    </>
  );
};

const Revoke: Scene = ({ f }) => {
  const cut = f * 0.42;
  const showCard = useProgress(f * 0.3, 10);
  return (
    <>
      <Glow colors={[C.bubble, C.sky, C.paper]} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - showCard }}>
        <Screen name="revoke-dialog" width={1500} />
        <Cursor path={[[0, 1600, 950], [f * 0.18, 1112, 725], [f * 0.22, 1112, 725, true]]} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 60, opacity: showCard }}>
        <Card title="Agent 1" paint={0} left={0.03} cap={1} perTx="0.5" expires="6d left" width={900} cutAt={cut} />
        <div style={{ ...H2, opacity: useProgress(cut + 12, 14) }}>Revoked. Done.</div>
      </AbsoluteFill>
    </>
  );
};

const Stack: Scene = ({ f }) => {
  const frame = useCurrentFrame();
  const items = ["Soroban", "OpenZeppelin smart accounts", "x402", "Passkeys", "Stellar Wallets Kit", "USDC", "Stellar RPC"];
  return (
    <>
      <Glow colors={[C.sky, C.mint, C.cta, C.bubble]} />
      <Centered><div style={{ ...H1, fontSize: 120 }}><Words text="Built on Stellar." start={f * 0.45} /></div></Centered>
      {items.map((item, i) => {
        const s = useSpring(4 + i * 5, { damping: 13, stiffness: 150 });
        const angle = (i / items.length) * Math.PI * 2 + frame / 140;
        return (
          <div key={item} style={{ position: "absolute", left: 960 + Math.cos(angle) * 700 * s, top: 540 + Math.sin(angle) * 360 * s, transform: "translate(-50%, -50%)", opacity: s }}>
            <span style={{ display: "inline-block", whiteSpace: "nowrap", fontSize: 40, fontWeight: 600, padding: "14px 30px", borderRadius: 99, border: `3px solid ${C.ink}`, background: PAINTS[i % 4] }}>{item}</span>
          </div>
        );
      })}
    </>
  );
};

const End: Scene = ({ f }) => {
  const logo = useSpring(4, { damping: 11, stiffness: 140 });
  return (
    <>
      <Glow colors={["#21523a", "#1d3a66", "#5a3a00"]} dark />
      <Centered style={{ flexDirection: "column", gap: 34, color: C.paper }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30, transform: `scale(${0.85 + logo * 0.15})`, opacity: logo }}>
          <div style={{ background: C.paper, borderRadius: 30, padding: 14 }}><Logo size={120} /></div>
          <span style={{ ...H1, fontSize: 140 }}>AgentAllowance</span>
        </div>
        <div style={{ fontSize: 60, fontWeight: 600, opacity: useProgress(f * 0.25, 16) }}>Spending power, with limits.</div>
        <div style={{ marginTop: 40, fontFamily: MONO, fontSize: 34, opacity: useProgress(f * 0.45, 16) }}>github.com/Prasannaverse13/agent-allowance</div>
        <div style={{ fontSize: 30, opacity: useProgress(f * 0.55, 16) * 0.7 }}>Stellar Hacks: Full Orbit · Live on Stellar testnet</div>
      </Centered>
    </>
  );
};

export const SCENE_COMPONENTS = {
  hook: Hook, problem: Problem, reveal: Reveal, policy: Policy, signin: SignIn, create: Create,
  pay: Pay, blocked: Blocked, bypass: Bypass, revoke: Revoke, stack: Stack, end: End,
} as const;
