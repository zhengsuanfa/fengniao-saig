import React, { useEffect, useRef, useState } from "react";
import registration from "./assets/prism-reception.jpg";
import wall from "./assets/prism-photowall.jpg";
import hallPhoto from "./assets/hall.jpg";
import lawnPhoto from "./assets/lawn.jpg";
import { demoViews } from "./pointViews.js";
import { aiPhoto } from "./visual";
import { projectQuote } from "./quoteSeed.js";
import { readRates } from "./rates.js";
import { PRICE_BOOK, usesBook } from "./engine.js";
import { CODES } from "./codes.js";
import { printItems } from "./printItems.js";
import { inspectionSeed, localTool, projectKey } from "./execution.js";
import { connectInspection } from "./inspectionBridge.js";
import quote from "./quote27.html?raw";
import inspection from "./inspection28.html?raw";
import print from "./print29.html?raw";
import correct from "./samples/quote-correct.json";
import exercise from "./samples/quote-review.json";
import { exportQuote } from "./quoteWorkbook.js";

async function inspectionProject(p) {
  if (!p) return null;
  const ref = aiPhoto(p);
  const options = {};
  if (ref && !p.custom && ["A", "B"].includes(p.key)) {
    options.demo = p.key;
    if (p.key === "A") options.individual = { C: registration, D: wall };
    // 三张示例照片演示本机比对：施工前空场、拍错点位、模拟完工。
    const v = demoViews[p.key];
    options.samples = p.key === "A"
      ? [
          { key: "empty", point: "A-01", title: "主舞台 · 施工前空场（模拟）", src: hallPhoto },
          { key: "wrong", point: "C-01", title: "签到台 · 误拍成合影墙（模拟）", src: wall },
          { key: "mock", point: "D-01", title: "合影墙 · 完工（由效果图模拟）", src: wall },
        ]
      : [
          { key: "empty", point: "A-01", title: "舞台 · 施工前空场（模拟）", src: lawnPhoto, region: v.A },
          { key: "wrong", point: "C-01", title: "签到台 · 误拍成换书架（模拟）", src: ref, region: v.D },
          { key: "mock", point: "D-01", title: "换书架 · 完工（由效果图模拟）", src: ref, region: v.D },
        ];
  } else if (ref && p.calibration) {
    const image = new Image();
    image.src = ref;
    try {
      await image.decode();
      options.size = [image.naturalWidth, image.naturalHeight];
    } catch {
      // Leave unverified points open for a manually supplied reference.
    }
  }
  return inspectionSeed(p, ref, options);
}

const tools = {
  27: ["报价与复核", quote, p => p && projectQuote(p)],
  28: ["现场验收", inspection, inspectionProject],
  29: [
    "印刷出件",
    print,
    // 印刷清单由方案物料生成，编号与物料清单、报价一致（#26 → #29）。
    (p) => ({ name: p?.name || "", key: p ? projectKey(p) : "", sample: p != null && p.key !== "C", items: p ? printItems(p) : null }),
  ],
};
// Retain unsaved edits across tabs. Only invalidate the tool whose actual input changed.
export function ExecutionWorkspace({ tool, project, projectId, openBudget, onQuote }) {
  const [sessions, setSessions] = useState([]);
  const activeScope = useRef();
  activeScope.current = { projectId, notes: project?.notes };
  const key = tool ? projectId + "-" + tool : "";
  useEffect(() => {
    if (tool === 28) return connectInspection();
  }, [key, tool]);
  useEffect(() => {
    if (!tool) return;
    const [title, html, make] = tools[tool];
    let cancelled = false;
    function mount(seed) {
      if (cancelled) return;
      const version = JSON.stringify(seed);
      setSessions((all) => {
        const current = all.find((s) => s.key === key);
        if (current?.live.version === version) return all;
        let input = seed;
        if (tool === 27 && seed) {
          input = { ...seed.data, examples: undefined,
            book: project.key === "C" && usesBook(project) ? PRICE_BOOK : "", codes: CODES };
          if (project.key !== "C") input.examples = { correct, exercise };
        }
        const source = localTool(html, input);
        return [
          ...all.filter((s) => s !== current),
          { key, title, source, live: { version }, basis: seed?.basis, projectId, tool },
        ];
      });
    }
    const seed = make(project);
    if (tool === 28) seed.then(mount);
    else mount(seed);
    return () => {
      cancelled = true;
    };
  }, [tool, project, key]);
  return (
    <div className="fn-tool-workspace" hidden={!tool}>
      {sessions.map((s) => (
        <iframe
          key={s.key}
          name={"fn-inline-" + s.key.slice(-2)}
          title={s.title}
          hidden={s.key !== key}
          srcDoc={s.source}
          referrerPolicy="no-referrer"
          onLoad={s.tool !== 27 ? undefined : e => {
            const quotePage = e.currentTarget.contentWindow.fnQuote;
            if (!quotePage) return;
            quotePage.connect({
              exportQuote, readRates, openBudget,
              scope: () => activeScope.current.projectId === s.projectId ? activeScope.current.notes : "",
              change(data) {
                if (!s.basis) return;
                // Remember the echo before updating React, keeping focus, scroll
                // and the quote's undo stack intact during live edits.
                s.live.version = JSON.stringify({ basis: s.basis, data });
                onQuote(s.projectId, data, s.basis);
              },
            });
          }}
        />
      ))}
    </div>
  );
}
