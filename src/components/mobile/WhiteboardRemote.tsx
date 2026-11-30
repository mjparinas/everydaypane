"use client";

import { useEffect, useRef, useState } from "react";

import { BOARD_H, BOARD_W, WHITEBOARD_COLOURS, type WhiteboardData, type WhiteboardStroke } from "@/lib/whiteboard";

export function WhiteboardRemote() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef<WhiteboardData | null>(null);
  const [board, setBoard] = useState<WhiteboardData | null>(null);
  const [colour, setColour] = useState<string>(WHITEBOARD_COLOURS[0] ?? "#111827");
  const [tool, setTool] = useState<"pen" | "erase">("pen");
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const drawing = useRef<{ id: string; points: number[] } | null>(null);

  function paint(data: WhiteboardData) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const s of data.strokes) {
      if (s.points.length < 4) continue;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = s.width * (canvas.width / BOARD_W);
      ctx.strokeStyle = s.tool === "erase" ? "#fafafa" : s.colour;
      ctx.globalCompositeOperation = s.tool === "erase" ? "destination-out" : "source-over";
      ctx.beginPath();
      ctx.moveTo(s.points[0]! * (canvas.width / BOARD_W), s.points[1]! * (canvas.height / BOARD_H));
      for (let i = 2; i < s.points.length; i += 2) {
        ctx.lineTo(s.points[i]! * (canvas.width / BOARD_W), s.points[i + 1]! * (canvas.height / BOARD_H));
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  useEffect(() => {
    let live = true;
    void fetch("/api/family/whiteboard/")
      .then(async (r) => {
        if (!r.ok) throw new Error("load");
        return (await r.json()) as WhiteboardData;
      })
      .then((data) => {
        if (!live) return;
        boardRef.current = data;
        setBoard(data);
        paint(data);
        setError("");
      })
      .catch(() => {
        if (live) setError("Couldn't load the whiteboard.");
      });
    return () => {
      live = false;
    };
  }, [tick]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 3_000);
    return () => window.clearInterval(id);
  }, []);

  function boardPoint(ev: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * BOARD_W;
    const y = ((ev.clientY - rect.top) / rect.height) * BOARD_H;
    return [Math.round(x), Math.round(y)];
  }

  function onDown(ev: React.PointerEvent<HTMLCanvasElement>) {
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const [x, y] = boardPoint(ev);
    drawing.current = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, points: [x, y] };
  }

  function onMove(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !boardRef.current) return;
    const [x, y] = boardPoint(ev);
    drawing.current.points.push(x, y);
    const preview: WhiteboardStroke = {
      id: drawing.current.id,
      tool,
      colour: tool === "erase" ? "#000000" : colour,
      points: drawing.current.points,
      width: tool === "erase" ? 28 : 6,
    };
    paint({ ...boardRef.current, strokes: [...boardRef.current.strokes, preview] });
  }

  async function onUp() {
    const stroke = drawing.current;
    drawing.current = null;
    const current = boardRef.current;
    if (!stroke || !current || stroke.points.length < 4) return;
    const r = await fetch("/api/family/whiteboard/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        op: "stroke",
        revision: current.revision,
        stroke: {
          id: stroke.id,
          tool,
          colour: tool === "erase" ? "#000000" : colour,
          points: stroke.points,
          width: tool === "erase" ? 28 : 6,
        },
      }),
    });
    if (!r.ok) {
      setTick((n) => n + 1);
      if (r.status !== 409) setError("Couldn't save that stroke.");
      return;
    }
    const body = (await r.json()) as { board: WhiteboardData };
    boardRef.current = body.board;
    setBoard(body.board);
    paint(body.board);
  }

  async function clearBoard() {
    const current = boardRef.current;
    if (!current) return;
    const r = await fetch("/api/family/whiteboard/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ op: "clear", revision: current.revision }),
    });
    if (!r.ok) {
      setTick((n) => n + 1);
      return;
    }
    const body = (await r.json()) as { board: WhiteboardData };
    boardRef.current = body.board;
    setBoard(body.board);
    paint(body.board);
  }

  return (
    <div className="grid gap-3">
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {WHITEBOARD_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            className={`h-8 w-8 rounded-full border-2 ${colour === c && tool === "pen" ? "border-zinc-900" : "border-transparent"}`}
            style={{ background: c }}
            onClick={() => {
              setTool("pen");
              setColour(c);
            }}
          />
        ))}
        <button type="button" className={`btn-ghost text-sm ${tool === "erase" ? "font-bold" : ""}`} onClick={() => setTool("erase")}>
          Eraser
        </button>
        <button type="button" className="btn-ghost text-sm text-red-600" onClick={() => void clearBoard()}>
          Clear
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={800}
        height={450}
        className="w-full touch-none rounded-xl border border-zinc-200 bg-zinc-50"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={() => void onUp()}
        onPointerCancel={() => {
          drawing.current = null;
        }}
      />
      {!board ? <p className="text-sm text-zinc-500">Loading board…</p> : null}
    </div>
  );
}
