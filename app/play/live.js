import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet, AppState } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Zap, Send, LogIn, RefreshCw, Eraser, Flag, Heart } from "lucide-react-native";
import PlayShell, { PlayButton, playStyles } from "../../components/play/PlayShell";
import DrawPad, { DrawingView, compactPathData } from "../../components/play/DrawPad";
import LiveResultBody, { resultNames } from "../../components/play/LiveResultBody";
import FloatingHearts from "../../components/FloatingHearts";
import { C, fonts } from "../../lib/theme";
import { useApp } from "../../lib/appState";
import { bank, splitPair } from "../../lib/play/banks";
import { cardText, normWord, liveIndexAt } from "../../lib/play/rules";
import { useEffectiveAdult } from "../../lib/play/adult";
import { liveCreate, liveJoin, liveState, liveStart, liveAnswer, liveEnd } from "../../lib/play/api";
import { shareText } from "../../lib/play/share";
import { addHistory, liveRecord } from "../../lib/play/history";
import { useLiveInvite } from "../../lib/play/useLiveInvite";
import { track } from "../../lib/analytics";
import { EV } from "../../lib/events";

/* Live: two phones, one room, the same moment.

   One person creates a room. A paired partner gets it handed over (a push
   and a "join" card, see lib/liveInvites on the server), so nobody types a
   code; anyone else joins with the 6-letter code. The host presses Start, and
   both phones run the server's clock from then on. The phone asks the server
   for the room about once a second — the partner's answers only arrive once
   the game is over. Finished games are kept in the history (lib/play/history).

   Kinds: swipe (5 s this-or-that), whomore (5 s who's-more), sync (10 s, one
   word), love (60 s list), draw (take turns drawing and guessing), portrait
   (60 s to draw each other, at the same time) and relay (a story, a few words
   each, in turns). */

const KINDS = ["swipe", "whomore", "sync", "love", "draw", "portrait", "relay"];
const NAME_KEY = {
  swipe: "gLiveSwipeName",
  whomore: "gLiveWhoName",
  sync: "gSyncName",
  love: "gLoveName",
  draw: "gDrawName",
  portrait: "gLivePortraitName",
  relay: "gLiveRelayName",
};
const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const POLL_MS = 1000;

export default function LiveGame() {
  const params = useLocalSearchParams();
  const startKind = KINDS.includes(params.kind) ? params.kind : null;
  const { t, lang, me, api, isDemo, myName, partnerName } = useApp();
  const b = bank(lang);
  const adult = useEffectiveAdult();
  const paired = !!me?.pairId && !isDemo;
  // Only a real first name goes to the room; the fallback ("Me") is local.
  const sendName = myName && myName !== t.me ? myName : null;
  const [room, setRoom] = useState(null); // { code, token, role }
  const [st, setSt] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [invited, setInvited] = useState(false); // my room was handed to my partner
  const [joinCode, setJoinCode] = useState(typeof params.code === "string" ? params.code.toUpperCase() : "");
  const [, setTick] = useState(0);
  const offset = useRef(0);
  const saved = useRef(null);
  const autoJoined = useRef(false);
  const { invite, clear: clearInvite } = useLiveInvite(!room || !!st?.done);
  const names = resultNames(st, { t, myName, partnerName, paired });

  const errText = (e) => {
    const m = String(e?.message || "");
    if (m === "ROOM_FULL") return t.liveErrFull;
    if (m === "NOT_FOUND") return t.liveErrNotFound;
    if (m === "EXPIRED") return t.liveErrExpired;
    return t.plErrNet;
  };

  const poll = useCallback(async () => {
    if (!room) return;
    try {
      const s = await liveState(room.code, room.token);
      offset.current = s.now - Date.now();
      setSt(s);
      setError(null);
    } catch (e) {
      const m = String(e?.message || "");
      if (m === "EXPIRED" || m === "NOT_FOUND" || m === "Forbidden") setError(errText(e));
    }
  }, [room]); // eslint-disable-line

  // Poll while in a room and the game isn't over; pause in the background.
  useEffect(() => {
    if (!room || st?.done) return undefined;
    poll();
    let timer = setInterval(poll, POLL_MS);
    const sub = AppState.addEventListener("change", (s) => {
      clearInterval(timer);
      if (s === "active") {
        poll();
        timer = setInterval(poll, POLL_MS);
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [room, st?.done, poll]);

  // A local tick for countdowns between polls.
  useEffect(() => {
    if (!st?.startAt || st.done) return undefined;
    const timer = setInterval(() => setTick((x) => x + 1), 200);
    return () => clearInterval(timer);
  }, [st?.startAt, st?.done]);

  const create = async (kind) => {
    setBusy(true);
    setError(null);
    try {
      const r = await liveCreate(kind, lang, adult, sendName);
      setSt(null);
      setInvited(false);
      setRoom(r);
      track(EV.GAME_OPENED, { game: `live_${kind}`, role: "host" });
      // Paired: hand the room straight to the partner, no code needed.
      if (paired && api?.sendLiveInvite) {
        api
          .sendLiveInvite(r.code, r.token)
          .then(() => setInvited(true))
          .catch(() => {});
      }
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const join = async (codeArg, via = "code") => {
    const code = String(typeof codeArg === "string" ? codeArg : joinCode).trim().toUpperCase();
    if (!CODE_RE.test(code)) {
      setError(t.liveErrNotFound);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await liveJoin(code, null, sendName);
      setSt(null);
      setInvited(false);
      setRoom(r);
      clearInvite();
      track(EV.GAME_OPENED, { game: "live_join", role: "guest", via });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = () => {
    setRoom(null);
    setSt(null);
    setError(null);
    setInvited(false);
  };

  // Opened from the partner's invite (push): join straight away.
  useEffect(() => {
    if (autoJoined.current || room) return;
    const code = typeof params.code === "string" ? params.code.toUpperCase() : "";
    if (!CODE_RE.test(code)) return;
    autoJoined.current = true;
    join(code, "push");
  }, [params.code]); // eslint-disable-line

  // Keep every finished game, once, so it can be looked at again later.
  useEffect(() => {
    if (!st?.done || !st.code || saved.current === st.code) return;
    saved.current = st.code;
    addHistory(liveRecord(st, names));
    track(EV.GAME_FINISHED, { game: `live_${st.kind}` });
  }, [st?.done, st?.code]); // eslint-disable-line

  // The partner opened a room for us: one tap to join (or "again" after a game).
  const inviteCard =
    invite && invite.code !== room?.code ? (
      <View style={[playStyles.card, styles.inviteCard]}>
        <Text style={styles.inviteText}>
          {t.liveInvited.replace("{p}", invite.fromName || partnerName).replace("{g}", t[NAME_KEY[invite.kind]] || "")}
        </Text>
        <PlayButton label={t.liveInviteJoin} onPress={() => join(invite.code, "invite")} disabled={busy} icon={<Heart size={18} color={busy ? C.inkSoft : "#fff"} />} />
      </View>
    ) : null;

  /* ── Not in a room yet: create one or join with a code ── */
  if (!room) {
    return (
      <PlayShell
        title={startKind ? t[NAME_KEY[startKind]] : t.liveJoin}
        sub={startKind ? t[`${NAME_KEY[startKind].replace("Name", "Desc")}`] : null}
        howto={startKind ? `live_${startKind}` : null}
      >
        {inviteCard}
        {startKind && (
          <PlayButton
            label={paired ? t.liveCreatePaired.replace("{p}", partnerName) : t.liveCreate}
            onPress={() => create(startKind)}
            disabled={busy}
            icon={<Zap size={18} color={busy ? C.inkSoft : "#fff"} />}
          />
        )}
        <View style={[playStyles.card, { gap: 10, marginTop: startKind ? 8 : 0 }]}>
          <Text style={playStyles.kicker}>{t.liveJoin}</Text>
          <TextInput
            value={joinCode}
            onChangeText={(v) => setJoinCode(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            placeholder={t.liveCodePh}
            placeholderTextColor={C.inkSoft}
            autoCapitalize="characters"
            autoCorrect={false}
            style={styles.codeInput}
            onSubmitEditing={() => join()}
          />
          <PlayButton label={t.liveJoin} onPress={() => join()} disabled={busy || joinCode.length !== 6} tone="ghost" icon={<LogIn size={18} color={C.pinkText} />} />
        </View>
        {busy && <ActivityIndicator color={C.pinkText} />}
        {!!error && <Text style={styles.error}>{error}</Text>}
      </PlayShell>
    );
  }

  if (!st) {
    return (
      <PlayShell>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={C.pinkText} />}
      </PlayShell>
    );
  }

  const title = t[NAME_KEY[st.kind]];

  /* ── Lobby ── */
  if (!st.startAt) {
    const host = st.role === "host";
    const start = async () => {
      setBusy(true);
      try {
        await liveStart(room.code, room.token);
        await poll();
      } catch (e) {
        setError(errText(e));
      } finally {
        setBusy(false);
      }
    };
    return (
      <PlayShell
        title={title}
        howto={`live_${st.kind}`}
        footer={host ? <PlayButton label={t.liveStart} onPress={start} disabled={busy || !st.partnerHere} icon={<Zap size={18} color={busy || !st.partnerHere ? C.inkSoft : "#fff"} />} /> : null}
      >
        {host && invited && !st.partnerHere && (
          <View style={[playStyles.card, styles.inviteCard]}>
            <Text style={styles.inviteText}>{t.liveInviteSent.replace("{p}", partnerName)}</Text>
          </View>
        )}
        <View style={[playStyles.card, { alignItems: "center", gap: 8, paddingVertical: 22 }]}>
          <Text style={playStyles.kicker}>{invited ? t.liveCodeOther : t.liveCode}</Text>
          <Text style={styles.code} selectable>{st.code}</Text>
          {host && (
            <Pressable onPress={() => shareText(t.liveShareMsg.replace("{c}", st.code)).catch(() => {})} style={styles.shareBtn} hitSlop={8} accessibilityRole="button">
              <Send size={15} color={C.pinkText} />
              <Text style={styles.shareLabel}>{t.liveShare}</Text>
            </Pressable>
          )}
        </View>
        <View style={{ alignItems: "center", gap: 10, paddingTop: 6 }}>
          {host && !st.partnerHere && <ActivityIndicator color={C.pinkText} />}
          <Text style={styles.status}>
            {host
              ? st.partnerHere
                ? t.livePartnerInName.replace("{p}", names.them)
                : t.liveWaiting
              : t.liveWaitHostName.replace("{p}", names.them)}
          </Text>
        </View>
        {!!error && <Text style={styles.error}>{error}</Text>}
      </PlayShell>
    );
  }

  const props = { room, st, t, b, offset, poll, leave, again: () => create(st.kind), names, inviteCard };
  if (st.kind === "draw") return <DrawRun {...props} title={title} />;
  if (st.kind === "portrait") return <PortraitRun {...props} title={title} />;
  if (st.kind === "relay") return <RelayRun {...props} title={title} />;
  return <TimedRun {...props} title={title} />;
}

/* ── Timed kinds: swipe, whomore, sync, love ─────────────────── */

function TimedRun({ room, st, t, b, offset, leave, again, title, names, inviteCard }) {
  const [sent, setSent] = useState({}); // index → value sent
  const [draft, setDraft] = useState("");
  const [loves, setLoves] = useState([]);
  const lastIdx = useRef(-1);
  const now = Date.now() + offset.current;
  const n = st.items.length;
  const idx = liveIndexAt(st.startAt, st.seconds, now);

  const send = useCallback(
    (i, value) => {
      setSent((s) => ({ ...s, [i]: value }));
      liveAnswer(room.code, room.token, i, value).catch(() => {});
    },
    [room]
  );

  // Sync: a word typed but not sent goes in as the round closes (the server
  // allows a moment of grace). Clear the box for the next prompt.
  useEffect(() => {
    if (idx === lastIdx.current) return;
    const prev = lastIdx.current;
    lastIdx.current = idx;
    if (st.kind === "sync" && prev >= 0 && prev < n && sent[prev] === undefined && draft.trim()) send(prev, draft.trim());
    if (st.kind === "sync") setDraft("");
  }, [idx]); // eslint-disable-line

  if (st.done) {
    // Only the host may restart (a new room); the guest goes back to joining.
    return (
      <ResultShell title={title} t={t} leave={leave} again={st.role === "host" ? again : leave} inviteCard={inviteCard}>
        <LiveResultBody st={st} names={names} />
      </ResultShell>
    );
  }

  if (idx < 0) {
    const secs = Math.max(1, Math.ceil((st.startAt - now) / 1000));
    return (
      <PlayShell title={title} scroll={false}>
        <View style={styles.center}>
          <Text style={playStyles.kicker}>{t.liveReady}</Text>
          <Text style={styles.countdown}>{secs}</Text>
        </View>
      </PlayShell>
    );
  }

  if (idx >= n) {
    return (
      <PlayShell title={title} scroll={false}>
        <View style={styles.center}>
          <Text style={styles.status}>{t.liveTimeUp}</Text>
          <ActivityIndicator color={C.pinkText} />
        </View>
      </PlayShell>
    );
  }

  const left = Math.max(0, st.startAt + (idx + 1) * st.seconds * 1000 - now);
  const bar = <View style={styles.bar}><View style={[styles.barFill, { width: `${(left / (st.seconds * 1000)) * 100}%` }]} /></View>;
  const head = (
    <>
      {n > 1 && <Text style={playStyles.kicker}>{t.plTypeCount.replace("{i}", String(idx + 1)).replace("{t}", String(n))}</Text>}
      {bar}
    </>
  );

  if (st.kind === "swipe" || st.kind === "whomore") {
    const who = st.kind === "whomore";
    const id = st.items[idx];
    // "Me" or the partner's name, so it's clear who "you" is.
    const sides = who ? [t.whoMe, names.them !== t.lblPartner ? names.them : t.whoYou] : splitPair(cardText(b, "thisOrThat", id));
    const picked = sent[idx];
    return (
      <PlayShell title={title} scroll={false}>
        {head}
        {who && <Text style={styles.prompt}>{cardText(b, "whoMore", id)}</Text>}
        <View style={styles.choices}>
          {[0, 1].map((v) => (
            <Pressable
              key={v}
              onPress={() => picked === undefined && send(idx, v)}
              style={[styles.choice, picked === v && styles.choiceOn, picked !== undefined && picked !== v && { opacity: 0.45 }]}
              accessibilityRole="button"
            >
              <Text style={[styles.choiceLabel, picked === v && { color: "#fff" }]}>{sides[v]}</Text>
            </Pressable>
          ))}
        </View>
      </PlayShell>
    );
  }

  if (st.kind === "sync") {
    const done = sent[idx] !== undefined;
    return (
      <PlayShell title={title}>
        {head}
        <Text style={styles.prompt}>{cardText(b, "syncWord", st.items[idx])}</Text>
        {done ? (
          <Text style={styles.sentWord}>{sent[idx]}</Text>
        ) : (
          <>
            <TextInput
              value={draft}
              onChangeText={(v) => setDraft(v.slice(0, 40))}
              placeholder={t.liveSyncPh}
              placeholderTextColor={C.inkSoft}
              style={styles.input}
              autoFocus
              returnKeyType="send"
              onSubmitEditing={() => draft.trim() && send(idx, draft.trim())}
            />
            <PlayButton label={t.liveGuessSend} onPress={() => draft.trim() && send(idx, draft.trim())} disabled={!draft.trim()} />
          </>
        )}
      </PlayShell>
    );
  }

  // love: one 60-second round; the whole list is sent on every add.
  const add = () => {
    const w = draft.trim();
    if (!w || loves.length >= 30) return;
    const next = [...loves, w];
    setLoves(next);
    setDraft("");
    send(0, next);
  };
  return (
    <PlayShell title={title}>
      {head}
      <Text style={styles.timer}>{Math.ceil(left / 1000)}</Text>
      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, 60))}
          placeholder={t.liveLovePh}
          placeholderTextColor={C.inkSoft}
          style={[styles.input, { flex: 1 }]}
          autoFocus
          blurOnSubmit={false}
          returnKeyType="done"
          onSubmitEditing={add}
        />
        <Pressable onPress={add} style={styles.addBtn} accessibilityRole="button">
          <Text style={styles.addLabel}>{t.liveAdd}</Text>
        </Pressable>
      </View>
      <Text style={playStyles.kicker}>{t.liveLoveCount.replace("{n}", String(loves.length))}</Text>
      <View style={styles.chips}>
        {loves.map((w, i) => (
          <Text key={i} style={styles.chip}>{w}</Text>
        ))}
      </View>
    </PlayShell>
  );
}

function ResultShell({ title, t, leave, again, inviteCard, children }) {
  const [hearts, setHearts] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setHearts(false), 2400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <PlayShell
      title={title}
      footer={
        <>
          {again !== leave && <PlayButton label={t.liveAgain} onPress={again} icon={<RefreshCw size={18} color="#fff" />} />}
          <PlayButton label={t.liveBack} onPress={leave} tone={again !== leave ? "ghost" : "primary"} />
        </>
      }
    >
      {inviteCard}
      <Text style={playStyles.kicker}>{t.liveResult}</Text>
      {children}
      <FloatingHearts active={hearts} />
    </PlayShell>
  );
}

/* ── Portrait: both draw each other for 60 s, at the same time ─── */

function PortraitRun({ room, st, t, offset, leave, again, title, names, inviteCard }) {
  const strokes = useRef([]);
  const [upload, setUpload] = useState("idle"); // idle | sending | sent | failed
  const [mineLocal, setMineLocal] = useState(null);
  const now = Date.now() + offset.current;
  const ends = st.startAt + st.seconds * 1000;
  const phase = now < st.startAt ? "count" : now < ends ? "draw" : "up";

  // Time's up: send the drawing once (one retry), keeping a copy to show.
  useEffect(() => {
    if (phase !== "up" || upload !== "idle") return;
    const data = compactPathData(strokes.current) || "M0 0";
    setMineLocal(data);
    setUpload("sending");
    (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await liveAnswer(room.code, room.token, 0, data);
          setUpload("sent");
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 900));
        }
      }
      setUpload("failed");
    })();
  }, [phase, upload, room]);

  if (st.done) {
    const again2 = st.role === "host" ? again : leave;
    // If my upload didn't make it, still show the copy kept on this phone.
    const shown = st.mine?.[0] || !mineLocal ? st : { ...st, mine: { 0: mineLocal } };
    return (
      <ResultShell title={title} t={t} leave={leave} again={again2} inviteCard={inviteCard}>
        <LiveResultBody st={shown} names={names} />
      </ResultShell>
    );
  }

  const secs = phase === "count" ? Math.max(1, Math.ceil((st.startAt - now) / 1000)) : Math.max(0, Math.ceil((ends - now) / 1000));
  return (
    <PlayShell title={title} scroll={false}>
      <Text style={styles.status}>
        {phase === "up" ? (upload === "failed" ? t.plErrNet : t.ptWaitPartner) : names.them !== t.lblPartner ? t.ptDrawName.replace("{p}", names.them) : t.ptDrawPartner}
      </Text>
      <Text style={styles.timer}>{phase === "count" ? `${t.liveReady} ${secs}` : t.portraitTime.replace("{s}", String(secs))}</Text>
      <View style={{ alignItems: "center", gap: 10 }}>
        <DrawPad size={300} disabled={phase !== "draw"} onChange={(s) => (strokes.current = s)} />
        {phase === "up" && upload !== "failed" && <ActivityIndicator color={C.pinkText} />}
      </View>
    </PlayShell>
  );
}

/* ── Word relay: a story, a few words each; host writes first ──── */

function RelayRun({ room, st, t, poll, leave, again, title, names, inviteCard }) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const story = st.story || [];
  const turn = story.findIndex((x) => !x);
  const writer = (i) => (i % 2 === 0 ? "host" : "guest");
  const myTurn = turn >= 0 && writer(turn) === st.role;
  const written = story.filter(Boolean);

  const add = async () => {
    const w = draft.trim();
    if (!w || busy || !myTurn) return;
    setBusy(true);
    setErr(null);
    try {
      await liveAnswer(room.code, room.token, turn, w);
      setDraft("");
      await poll();
    } catch {
      setErr(t.plErrNet);
    } finally {
      setBusy(false);
    }
  };

  const end = async () => {
    setBusy(true);
    try {
      await liveEnd(room.code, room.token);
      await poll();
    } catch {
      // Try again.
    } finally {
      setBusy(false);
    }
  };

  const storyCard = (
    <View style={[playStyles.card, { minHeight: 140 }]}>
      <Text style={styles.storyText}>
        {story.map((x, i) =>
          x ? (
            <Text key={i} style={writer(i) === st.role ? null : styles.storyThem}>
              {i ? " " : ""}
              {x}
            </Text>
          ) : null
        )}
        {!written.length && <Text style={{ color: C.inkSoft }}>…</Text>}
      </Text>
    </View>
  );

  if (st.done || turn === -1) {
    const again2 = st.role === "host" ? again : leave;
    return (
      <ResultShell title={title} t={t} leave={leave} again={again2} inviteCard={inviteCard}>
        <LiveResultBody st={st} names={names} />
      </ResultShell>
    );
  }

  return (
    <PlayShell title={title}>
      <Text style={playStyles.kicker}>{t.ptRelayLeft.replace("{n}", String(story.length - written.length))}</Text>
      {storyCard}
      {myTurn ? (
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, 60))}
            placeholder={t.relayPh}
            placeholderTextColor={C.inkSoft}
            style={[styles.input, { flex: 1 }]}
            autoFocus
            blurOnSubmit={false}
            returnKeyType="done"
            onSubmitEditing={add}
          />
          <Pressable onPress={add} style={[styles.addBtn, (!draft.trim() || busy) && { opacity: 0.5 }]} accessibilityRole="button">
            <Text style={styles.addLabel}>{t.relayAdd}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ alignItems: "center", gap: 10, paddingTop: 6 }}>
          <ActivityIndicator color={C.pinkText} />
          <Text style={styles.status}>{names.them !== t.lblPartner ? t.relayWaitName.replace("{p}", names.them) : t.ptRelayWait}</Text>
        </View>
      )}
      {!!err && <Text style={styles.error}>{err}</Text>}
      {written.length >= 2 && (
        <Pressable onPress={end} disabled={busy} style={[styles.shareBtn, { alignSelf: "center" }]} hitSlop={8} accessibilityRole="button">
          <Flag size={15} color={C.inkSoft} />
          <Text style={[styles.shareLabel, { color: C.inkSoft }]}>{t.ptRelayEnd}</Text>
        </Pressable>
      )}
    </PlayShell>
  );
}

/* ── Draw & guess: rounds alternate; host draws first ─────────── */

function DrawRun({ room, st, t, b, poll, leave, again, title, names, inviteCard }) {
  const pad = useRef(null);
  const [guess, setGuess] = useState("");
  const [busy, setBusy] = useState(false);
  const [localSent, setLocalSent] = useState({}); // round → true, until the poll catches up
  const rounds = st.rounds || [];
  const r = rounds.findIndex((x, i) => !(x.drawing && x.guess) && !(localSent[`g${i}`] && x.drawing));

  const word = (i) => cardText(b, "syncWord", st.items[i]);
  // Whoever drew a round sees the other's guess as "their guess"; the one who
  // guessed sees it as their own.
  const guessLine = (x) => `${x.drawer === st.role ? names.them : names.me}: ${x.guess || "—"}`;

  if (st.done || r === -1) {
    const again2 = st.role === "host" ? again : leave;
    return (
      <ResultShell title={title} t={t} leave={leave} again={again2} inviteCard={inviteCard}>
        <LiveResultBody st={st} names={names} />
      </ResultShell>
    );
  }

  const x = rounds[r];
  const drawing = x.drawer === st.role;
  const roundLabel = t.liveRound.replace("{s}", String(r + 1)).replace("{t}", String(rounds.length));

  const sendDrawing = async () => {
    if (!pad.current || pad.current.isEmpty()) return;
    setBusy(true);
    try {
      await liveAnswer(room.code, room.token, r, pad.current.pathData());
      pad.current.clear();
      await poll();
    } catch {
      // Try again on the next tap.
    } finally {
      setBusy(false);
    }
  };
  const sendGuess = async () => {
    const g = guess.trim();
    if (!g) return;
    setBusy(true);
    try {
      await liveAnswer(room.code, room.token, r, g);
      setLocalSent((s) => ({ ...s, [`g${r}`]: true }));
      setGuess("");
      await poll();
    } catch {
      // Try again.
    } finally {
      setBusy(false);
    }
  };

  // Previous round's outcome, shown above the current one.
  const prev = r > 0 ? rounds[r - 1] : null;
  const prevLine = prev?.guess ? (
    <Text style={styles.prevLine}>
      {normWord(prev.guess) === normWord(word(r - 1)) ? `${t.liveDrawCorrect} ` : ""}
      {t.liveDrawAnswer.replace("{w}", word(r - 1))} · {guessLine(prev)}
    </Text>
  ) : null;

  if (drawing) {
    if (x.drawing) {
      return (
        <PlayShell title={title} scroll={false}>
          <Text style={playStyles.kicker}>{roundLabel}</Text>
          <View style={styles.center}>
            <DrawingView data={x.drawing} size={220} />
            <Text style={styles.status}>{t.liveGuessWait}</Text>
            <ActivityIndicator color={C.pinkText} />
          </View>
        </PlayShell>
      );
    }
    return (
      <PlayShell
        title={title}
        scroll={false}
        footer={<PlayButton label={t.liveDrawSend} onPress={sendDrawing} disabled={busy} icon={<Send size={18} color={busy ? C.inkSoft : "#fff"} />} />}
      >
        <Text style={playStyles.kicker}>{roundLabel}</Text>
        {prevLine}
        <Text style={styles.prompt}>{t.liveDrawYour.replace("{w}", word(r))}</Text>
        <View style={{ alignItems: "center", gap: 10 }}>
          <DrawPad ref={pad} size={300} />
          <Pressable onPress={() => pad.current?.clear()} style={styles.shareBtn} hitSlop={8} accessibilityRole="button">
            <Eraser size={15} color={C.inkSoft} />
            <Text style={[styles.shareLabel, { color: C.inkSoft }]}>{t.liveClear}</Text>
          </Pressable>
        </View>
      </PlayShell>
    );
  }

  if (!x.drawing) {
    return (
      <PlayShell title={title} scroll={false}>
        <Text style={playStyles.kicker}>{roundLabel}</Text>
        {prevLine}
        <View style={styles.center}>
          <Text style={styles.status}>{t.liveDrawWait}</Text>
          <ActivityIndicator color={C.pinkText} />
        </View>
      </PlayShell>
    );
  }

  return (
    <PlayShell title={title}>
      <Text style={playStyles.kicker}>{roundLabel}</Text>
      {prevLine}
      <View style={{ alignItems: "center" }}>
        <DrawingView data={x.drawing} size={260} />
      </View>
      <TextInput
        value={guess}
        onChangeText={(v) => setGuess(v.slice(0, 40))}
        placeholder={t.liveGuessPh}
        placeholderTextColor={C.inkSoft}
        style={styles.input}
        returnKeyType="send"
        onSubmitEditing={sendGuess}
      />
      <PlayButton label={t.liveGuessSend} onPress={sendGuess} disabled={busy || !guess.trim()} />
    </PlayShell>
  );
}

const styles = StyleSheet.create({
  codeInput: { fontFamily: fonts.bodyExtraBold, fontSize: 26, letterSpacing: 6, textAlign: "center", color: C.ink, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 14, paddingVertical: 12, backgroundColor: "#FFFDF9" },
  code: { fontFamily: fonts.bodyExtraBold, fontSize: 40, letterSpacing: 8, color: C.ink },
  shareBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 },
  shareLabel: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.pinkText },
  status: { fontFamily: fonts.bodyBold, fontSize: 16, color: C.ink, textAlign: "center" },
  error: { fontFamily: fonts.bodyBold, fontSize: 15, color: C.pinkText, textAlign: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingBottom: 40 },
  countdown: { fontFamily: fonts.scriptBold, fontSize: 96, lineHeight: 120, paddingHorizontal: 16, color: C.pinkText },
  bar: { height: 6, borderRadius: 3, backgroundColor: "rgba(120,100,70,0.12)", overflow: "hidden" },
  barFill: { height: 6, backgroundColor: C.pinkDeep },
  prompt: { fontFamily: fonts.scriptSemiBold, fontSize: 30, lineHeight: 40, paddingRight: 8, color: C.ink },
  choices: { flex: 1, justifyContent: "center", gap: 14, paddingBottom: 40 },
  choice: { minHeight: 110, borderRadius: 22, borderWidth: 1.5, borderColor: C.cardBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center", padding: 14 },
  choiceOn: { backgroundColor: C.pinkDeep, borderColor: C.pinkDeep },
  choiceLabel: { fontFamily: fonts.scriptBold, fontSize: 30, lineHeight: 40, paddingHorizontal: 4, color: C.ink, textAlign: "center" },
  input: { fontFamily: fonts.bodyRegular, fontSize: 17, color: C.ink, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: "#FFFDF9" },
  sentWord: { fontFamily: fonts.scriptBold, fontSize: 34, lineHeight: 44, paddingRight: 8, color: C.pinkText, textAlign: "center", marginTop: 10 },
  timer: { fontFamily: fonts.scriptBold, fontSize: 54, lineHeight: 66, paddingHorizontal: 10, color: C.pinkText, textAlign: "center" },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  addBtn: { backgroundColor: C.pinkDeep, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 12 },
  addLabel: { fontFamily: fonts.bodyExtraBold, fontSize: 15, color: "#fff" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: C.ink, backgroundColor: C.pink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, overflow: "hidden" },
  chipThem: { backgroundColor: "#E7EFE2" },
  score: { fontFamily: fonts.scriptBold, fontSize: 44, lineHeight: 56, paddingHorizontal: 20, letterSpacing: 3, color: C.pinkText, textAlign: "center" },
  verdict: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23, color: C.ink, textAlign: "center" },
  row: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.cardBorder, paddingVertical: 11, paddingHorizontal: 14, gap: 3 },
  rowSame: { backgroundColor: "#FFF6F7", borderColor: C.pinkDeep },
  rowQ: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText, marginBottom: 2 },
  rowLine: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 22, color: C.ink },
  rowWho: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.inkSoft },
  correct: { fontFamily: fonts.bodyExtraBold, fontSize: 14, color: C.pinkText },
  storyText: { fontFamily: fonts.bodyRegular, fontSize: 18, lineHeight: 30, color: C.ink },
  storyThem: { color: "#5E8152" },
  prevLine: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20, color: C.inkSoft },
});
