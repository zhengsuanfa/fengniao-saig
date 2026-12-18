import React, { useEffect, useState } from "react";
import registration from "./assets/prism-reception.jpg";
import wall from "./assets/prism-photowall.jpg";
import { aiPhoto } from "./visual";
import { quoteSeed } from "./quoteSeed.js";
import { inspectionSeed, localTool } from "./execution.js";
import { connectInspection } from "./inspectionBridge.js";
import quote from "./quote27.html?raw";
import inspection from "./inspection28.html?raw";
import print from "./print29.html?raw";
import correct from "./samples/quote-correct.json";
import exercise from "./samples/quote-review.json";

async function inspectionProject(p) {
  if (!p) return null;
  const ref = aiPhoto(p);
  const options = {};
  if (ref && !p.custom && ["A", "B"].includes(p.key)) {
    options.demo = p.key;
    if (p.key === "A") options.individual = { C: registration, D: wall };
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
  27: [
    "报价复核",
    quote,
    (p) => {
      if (!p) return null;
      const current = quoteSeed(p);
      return current.sample
        ? { ...current, examples: { correct, exercise } }
        : current;
    },
  ],
  28: ["现场验收", inspection, inspectionProject],
  29: [
    "印刷出件",
    print,
    (p) => ({ name: p?.name || "", sample: p != null && p.key !== "C" }),
  ],
};
// Retain unsaved edits across tabs. Only invalidate the tool whose actual input changed.
export function ExecutionWorkspace({ tool, project, projectId, openPrices }) {
  const [sessions, setSessions] = useState([]);
  useEffect(() => {
    if (tool !== 27) return;
    const receive = (e) => {
      if (
        e.data?.type === "fn-price-entry" &&
        e.source ===
          document.querySelector('iframe[name="fn-inline-27"]:not([hidden])')
            ?.contentWindow
      )
        openPrices();
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [tool, openPrices]);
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
        if (current?.version === version) return all;
        const source = localTool(html, seed);
        return [
          ...all.filter((s) => s !== current),
          { key, title, source, version },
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
        />
      ))}
    </div>
  );
}
