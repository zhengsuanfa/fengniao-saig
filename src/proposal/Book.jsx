import React, { useMemo, useRef, useImperativeHandle } from "react";
import { Ruler, MapPin, Maximize, Grid2X2 } from "lucide-react";
import { Logo } from "../Output";
import { Floor, Scene, aiPhoto, original, presetPhoto } from "../visual";
import { clean } from "../engine.js";
import { Axon, Front, Section, PhasePlan } from "./Drawings";
import { proposalData, amountInWords, num, cash, decimal } from "./content.js";
import { Preview } from "./Preview";
import "./book.css";

function Brand() {
  return (
    <div className="bk-brand">
      <Logo />
      蜂鸟创意
    </div>
  );
}
function Mark({ dark = false }) {
  return (
    <svg className="bk-mark" viewBox="0 0 500 360" aria-hidden="true">
      {Array.from({ length: 29 }, (_, i) => (
        <path
          key={i}
          stroke={dark ? "#85c4ff" : "#256aff"}
          fill="none"
          strokeWidth="1.1"
          d={
            "M" +
            12 * i +
            " -12 Q" +
            (145 + i * 4) +
            " " +
            (118 + i * 3) +
            " 530 " +
            (18 + 12 * i)
          }
        />
      ))}
    </svg>
  );
}
function Info({ title, children }) {
  return (
    <div className="bk-info">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
function Metric({ label, value, unit, Icon }) {
  return (
    <div className="bk-metric">
      <span>
        {Icon && <Icon />}
        {label}
      </span>
      <strong>{value}</strong> {unit && <i>{unit}</i>}
    </div>
  );
}
function Legend({ items }) {
  return (
    <div className="bk-legend">
      {items.map(([color, label]) => (
        <span key={label}>
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}
function Sheet({ page, index, count, data }) {
  const { p } = data;
  const [title, code, Body, variant, params] = page;
  const pageLabel = num(index + 1) + " / " + num(count);
  return (
    <section className={"sheet bk-" + variant} aria-label={title}>
      {index > 0 && (
        <>
          <div className="bk-mast">
            <Brand />
            <span>{p.name}</span>
            <b>
              {p.key !== "C" ? "模拟项目　/　" : ""}
              {code}
            </b>
          </div>
          <div className="bk-head">
            <h1>{title}</h1>
            <span>{params?.sub}</span>
          </div>
        </>
      )}
      <Body data={data} params={params} />
      {index > 0 && (
        <footer>
          <span>江岸区蜂鸟创意</span>
          <i />
          <span>
            {p.key === "C" ? "设计提案 · 讨论稿" : "模拟数据 · 仅供演示"}
            {data.source?.kind === "model"
              ? " · 文案由 " + data.source.model + " 撰写，数字经系统核对"
              : " · 模板文案"}
          </span>
          <b>{pageLabel}</b>
        </footer>
      )}
    </section>
  );
}
function Cover({ data: { p, g, a } }) {
  const photo = aiPhoto(p);
  return (
    <>
      <div className="bk-hero">
        {photo ? <img src={photo} alt="布置效果图 · 示意" /> : <Scene p={p} />}
      </div>
      <div className="bk-tint" />
      <Mark dark />
      <div className="bk-jacket-top">
        <Brand />
        <span>EVENT DESIGN & PRODUCTION</span>
        <b>{p.key === "C" ? "设计提案　/　讨论稿" : "模拟项目　/　演示稿"}</b>
      </div>
      <div className="bk-title">
        <h1
          style={{
            fontSize:
              p.name.length > 16
                ? "25pt"
                : p.name.length > 12
                  ? "33pt"
                  : "43pt",
          }}
        >
          {p.name}
        </h1>
        <p>空间设计与活动执行提案</p>
      </div>
      <div className="bk-jacket-foot">
        <div>
          <strong>{p.n}</strong> 席 <i /> {g.rows} 排
        </div>
        <div>
          <strong>
            {p.w} × {p.d}
          </strong>{" "}
          m 场地
        </div>
        <div>
          <strong>
            {a.w} × {a.d}
          </strong>{" "}
          m 舞台
        </div>
        <span>{photo ? "现场效果图" : "透视排布"} · 示意</span>
      </div>
    </>
  );
}
function Concept({ data }) {
  const {
    p,
    g,
    headline,
    colors,
    arrive,
    exit,
    ending,
    vipNote,
    tables,
    enters,
  } = data;
  return (
    <div className="bk-concept-grid">
      <div className="bk-concept-copy">
        <h2>{headline}</h2>
        <p>
          {data.narrative ||
            p.style ||
            "活动围绕主舞台展开，两侧座区由中央通道连接。"}
        </p>
        <Info title="来宾入场">
          {arrive}
          {vipNote}
        </Info>
        <Info title={tables ? "散场体验" : "离场安排"}>
          {exit}
          {ending}
        </Info>
        <div className="bk-palette">
          <div>
            建议配色 <span>{p.style}</span>
          </div>
          <div>
            {colors.map(([name, hex]) => (
              <span key={hex}>
                <i style={{ background: hex }} />
                {name} <small>{hex}</small>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="bk-axon-wrap">
        <div className="bk-diagram-tag">01　/　空间轴测 · 示意</div>
        <Axon data={data} />
        <Legend
          items={[
            ["#1453e5", "舞台与背景"],
            ["#668ac4", "观众席"],
            ...(data.vip ? [["#ef8430", "嘉宾席"]] : []),
            ...(g.zones.length > 2 ? [["#14968f", "配套点位"]] : []),
            ["#c9deff", enters ? "入场通道" : "主通道"],
          ]}
        />
      </div>
    </div>
  );
}
function Site({ data: { p, site, columns, keep } }) {
  return (
    <>
      <div className="bk-venue">
        <div>
          <div className="bk-image">
            <img src={original(p)} alt="原始场地" />
          </div>
          <div className="bk-caption">
            <b>01</b>{" "}
            {p.photo
              ? "场地原照"
              : p.key === "A"
                ? "场地参考 / Brian Wangenheim · Unsplash"
                : "场地参考 / Dawn McDonald · Unsplash"}
          </div>
        </div>
        <div>
          <div className="bk-image">
            {p.base && <img src={p.base} alt="客户平面图" />}
            <div className={p.base ? "bk-source-plan" : "bk-visible-plan"}>
              <Floor p={p} raw />
            </div>
          </div>
          <div className="bk-caption">
            <b>02</b> {p.base ? "原始平面图" : "原始点位示意"}　/　净宽 {p.w}{" "}
            m，进深 {p.d} m
          </div>
        </div>
      </div>
      <div className="bk-measures">
        <Metric
          Icon={Maximize}
          label="矩形范围面积"
          value={clean(p.w * p.d)}
          unit="㎡"
        />
        <Metric
          Icon={Ruler}
          label="场地净高"
          value={site.height || "待核"}
          unit={site.height && "m"}
        />
        <Metric
          Icon={MapPin}
          label="主入口宽度"
          value={site.entry || (p.key !== "C" ? 2.4 : "待核")}
          unit={(site.entry || p.key !== "C") && "m"}
        />
        <Metric
          Icon={Grid2X2}
          label="图中立柱"
          value={columns || "待核"}
          unit={columns ? "根" : ""}
        />
      </div>
      <p className="bk-note">
        {keep
          ? "图上 " +
            keep +
            " 处斜线区域全程留空，现场复核门扇开启范围与留空区边界。"
          : "复测入口、固定障碍与实际可用边界，确认设备装卸通道。"}
        面积按净宽乘进深计算，未扣除柱体及留空区。
      </p>
    </>
  );
}
function Points({ zones }) {
  return (
    <table className="bk-table bk-points">
      <thead>
        <tr>
          <th>编号</th>
          <th>设施</th>
          <th>X</th>
          <th>Y</th>
          <th>宽 × 深 × 高</th>
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.id}>
            <td>{z.id}</td>
            <td>{z.label}</td>
            <td>{z.x}</td>
            <td>{z.y}</td>
            <td>
              {z.w} × {z.d} × {z.h ?? "待核"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Layout({ data: { p, g, vip, keep, enters, seatNote } }) {
  return (
    <div className="bk-layout">
      <div className="bk-plan">
        <Floor p={p} publication />
        <Legend
          items={[
            ["#1453e5", "主舞台"],
            ["#53687d", "观众席"],
            ...(vip ? [["#ffbd68", "嘉宾席"]] : []),
            ...(keep ? [["#e28424", "留空区"]] : []),
            ["#1664ff", enters ? "机器人入场方向" : "入场方向"],
          ]}
        />
      </div>
      <div className="bk-locations">
        <div className="bk-section-title">
          点位坐标 <span>单位 m</span>
        </div>
        <Points zones={g.zones.slice(0, 8)} />
        <p>
          原点在场地左上角，向右为 X，向下为 Y。各点取设施左上角。
          {g.zones.length > 8 ? "其余点位见附表。" : ""}
        </p>
        <div className="bk-route">
          <strong>{seatNote}</strong>
          <p>
            座位中心距 0.62 m，排距 1 m。中央通道宽 {p.gap} m。
            {enters ? "开场前请保持通道畅通。" : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
function Appendix({ params }) {
  return (
    <>
      <Points zones={params.zones} />
      <p className="bk-note">
        坐标原点与功能分区图相同。单位为米，待核尺寸请在搭建前确认。
      </p>
    </>
  );
}
function Elevation({ data }) {
  const { a, b, g, site, front, last } = data;
  return (
    <>
      <div className="bk-tech-top">
        <div className="bk-blueprint">
          <div>01　/　正立面</div>
          <Front data={data} />
        </div>
        <div className="bk-readings">
          <div className="bk-section-title">
            尺寸核对 <span>单位 m</span>
          </div>
          {[
            ["舞台宽 × 深 × 高", a.w + " × " + a.d + " × " + a.h],
            [b.label + "宽 × 高", b.w + " × " + b.h],
            ["台体与背景总高", clean(a.h + b.h)],
            [
              "上方理论余量",
              site.height ? clean(site.height - a.h - b.h) : "净高待核",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
          <p>
            背景从台面起算。上方余量未扣除安装结构、灯架及管线，须现场复测。
          </p>
        </div>
      </div>
      <div className="bk-blueprint bk-section">
        <div>02　/　纵向排布</div>
        <Section data={data} />
      </div>
      <p className="bk-tech-note">
        从 {b.label} 前沿到首排座椅中心的水平距离为 {front} m
        {g.rows > 1 ? "，到末排为 " + last + " m" : ""}
        。图中每排以一把座椅表示，实际视线需结合坐姿复核。
      </p>
    </>
  );
}
function Render({ data: { p, a, b, seatNote, vipNote } }) {
  const ready = aiPhoto(p);
  return (
    <div className="bk-visual">
      <div className="bk-after">
        <Scene p={p} />
      </div>
      <div className="bk-visual-rail">
        <img src={original(p)} alt="布置前原照" />
        <span>布置前　/　场地原照</span>
        <Info title="舞台与背景">
          {a.w} m 宽台面搭配 {b.w} × {b.h} m {b.label}。
        </Info>
        <Info title="观众视角">
          {seatNote}。{vipNote || "中央通道宽 " + p.gap + " m。"}
        </Info>
        <p>
          {!ready
            ? "当前显示透视排布示意。"
            : presetPhoto(p)
              ? "预置示例图，非本次实时生成。"
              : p.calibration
                ? "场地原照与布置合成。"
                : "设计效果示意。"}
          画面供确认视觉方向，点位以平面图为准。
        </p>
      </div>
    </div>
  );
}
function PhaseStudy({ data }) {
  const { p, arrive, vipNote, robot, tables, exit, ending, keep } = data;
  const phases = [
    ["迎宾入座", "#1353cc", arrive + vipNote],
    [
      "机器人登场",
      "#dc550e",
      "来宾落座后，" +
        robot +
        " 台机器人沿 " +
        p.gap +
        " m 中央通道依次进入，在台前平地演示。",
    ],
    [
      tables ? "散场与体验" : "散场分流",
      "#007f75",
      "设备撤出后，恢复来宾通行。" + exit + ending,
    ],
  ];
  return (
    <div className="bk-phases">
      <div>
        {phases.map(([label, tone, copy], phase) => (
          <div key={label} style={{ "--phase": tone }}>
            <h2>
              <b>{num(phase + 1)}</b>
              {label}
            </h2>
            <PhasePlan data={data} phase={phase} tone={tone} />
            <p>{copy}</p>
          </div>
        ))}
      </div>
      <div className="bk-phase-note">
        <strong>联排前确认</strong>
        <p>
          请设备方实测机身宽度、转弯空间和制动距离，确定发车顺序与停机点。
          {keep ? keep + " 处门前留空区不设候场位。" : ""}箭头仅示意通行方向。
        </p>
      </div>
    </div>
  );
}
function Show({ data: { stages } }) {
  return (
    <div className="bk-rundown">
      <div className="bk-cue-row bk-cue-header">
        <span>阶段</span>
        <span>建议负责人</span>
        <span>现场动作</span>
        <span>交接条件</span>
      </div>
      {stages.map(([name, who, doIt, done], i) => (
        <div key={i} className="bk-cue-row">
          <div>
            <b>{num(i + 1)}</b>
            <strong>{name}</strong>
          </div>
          <span>{who}</span>
          <p>{doIt}</p>
          <p>{done}</p>
        </div>
      ))}
      <p className="bk-note">
        流程顺序与分工为执行建议。进撤场时段、彩排时间及各环节时长由主办方与场地方确认。
      </p>
    </div>
  );
}

function Materials({ data: { q, owned } }) {
  const suggestions = q.goods.filter((v) => v.suggested);
  return (
    <>
      <table className="bk-table bk-materials">
        <thead>
          <tr>
            <th>编号</th>
            <th>物料名称</th>
            <th>尺寸与规格</th>
            <th>建议材质与配置</th>
            <th>数量</th>
            <th>用量依据</th>
          </tr>
        </thead>
        <tbody>
          {q.goods.map((v, i) => (
            <tr key={v.id}>
              <td>M{num(i + 1)}</td>
              <td>{v.name.replace(/（客户自带）| · 客户自带/, "")}</td>
              <td>{v.spec}</td>
              <td>{v.mat}</td>
              <td>
                {v.q} {v.unit}
              </td>
              <td>
                {v.supplied
                  ? "客户自带"
                  : v.suggested
                    ? "建议用量"
                    : v.adjustable
                      ? "项目填写"
                      : "方案用量"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bk-material-notes">
        <Info title="计量口径">
          舞台按宽 × 深，背景按宽 × 高计面积。立体物件按宽 × 深 ×
          高标注，尺寸单位为米。
        </Info>
        <Info title={owned.length ? "自带物料交接" : "进场前复核"}>
          {owned.length ? "客户自带物料不计租金，进场前核对规格和交接人。" : ""}
          {suggestions.length
            ? "建议用量须由执行方复核。"
            : "下单前核实材质、色样和到场数量。"}
        </Info>
      </div>
    </>
  );
}
function Pricing({ data: { p, q, issues, balance, budget, outlay } }) {
  return (
    <>
      <div className="bk-bill-summary">
        <Metric label="含税预算上限" value={budget} />
        <Metric label="含税合计" value={!issues && q.total == null ? "待确认税率" : cash(q.total)} />
        <Metric
          label={issues ? "已填单价（不含自带项）" : "预算核算"}
          value={
            issues
              ? outlay.length - issues + " / " + outlay.length + " 项"
              : balance || "预算待定"
          }
        />
      </div>
      <table className="bk-table bk-quote">
        <thead>
          <tr>
            <th>序号</th>
            <th>项目</th>
            <th>计价依据</th>
            <th>数量</th>
            <th>{q.kind === "net" ? "未税" : "含税"}单价</th>
            <th>{q.kind === "net" ? "未税" : "含税"}小计</th>
          </tr>
        </thead>
        <tbody>
          {q.list.map((v, i) => (
            <tr key={v.id}>
              <td>{num(i + 1)}</td>
              <td>{v.name}</td>
              <td>
                {v.spec}
                {v.suggested ? "（建议用量）" : ""}
              </td>
              <td>
                {v.q} {v.unit}
              </td>
              <td>{v.price == null ? <em>待询价</em> : decimal(v.price)}</td>
              <td>{v.cost == null ? "—" : decimal(v.cost / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bk-quote-note">
        <b>
          {issues
            ? issues + " 项待询价，单价补齐后核算合计"
            : q.total == null ? "报价税率待确认" : "人民币大写　" + amountInWords(q.total)}
        </b>
        <span>
          {p.key !== "C" ? "模拟价格，仅供演示。" : ""}
          {p.notes}
        </span>
      </div>
    </>
  );
}
function Handover({ data: { checks, issues } }) {
  return (
    <div className="bk-signoff">
      <div className="bk-close">
        <Mark dark />
        <div className="bk-eyebrow">项目交接</div>
        <h2>
          定稿前
          <br />
          共同确认
        </h2>
        <p>
          {issues
            ? "请先确认空间布置和物料范围，再补齐单价及税率并核对总额。"
            : "请核对本次布置、执行分工和费用，确认后再安排制作与进场。"}
        </p>
        <span>讨论稿，需经现场复核后另出施工图。</span>
      </div>
      <div className="bk-review">
        {checks.map(([who, label, detail], i) => (
          <div className="bk-decision" key={i}>
            <i />
            <div>
              <b>{label}</b>
              <strong>{who}</strong>
              <p>{detail}</p>
            </div>
          </div>
        ))}
        <div className="bk-sign">
          <span>主办方</span>
          <span>执行方</span>
          <span>日期</span>
        </div>
      </div>
    </div>
  );
}

function chapters(d) {
  const { p, g, q, garden } = d;
  const pages = [
    ["封面", "", Cover, "cover"],
    [
      "创意与空间构想",
      "DESIGN CONCEPT",
      Concept,
      "concept",
      { sub: garden ? "户外活动" : "室内活动" },
    ],
    [
      "场地条件与原始点位",
      "SITE SURVEY",
      Site,
      "site",
      { sub: "现场资料　/　尺寸待复测" },
    ],
    [
      "功能分区与入场动线",
      "FLOOR PLAN",
      Layout,
      "layout-page",
      { sub: p.n + " 席　/　" + g.rows + " 排　/　中央通道 " + p.gap + " m" },
    ],
    [
      "舞台立面与座席排布",
      "STAGE & SEATING",
      Elevation,
      "tech",
      { sub: "尺寸示意　/　非施工图" },
    ],
    [
      "现场效果图 · 示意",
      "VISUALIZATION",
      Render,
      "render",
      {
        sub: aiPhoto(p)
          ? presetPhoto(p)
            ? "预置示例　/　主视角"
            : p.calibration
            ? "原照合成　/　主视角"
            : "设计效果　/　主视角"
          : "透视排布　/　主视角",
      },
    ],
    [
      "活动流程与现场分工",
      "RUN OF SHOW",
      Show,
      "show",
      { sub: "建议执行顺序　/　具体时间待定" },
    ],
    [
      "物料与制作规格",
      "PRODUCTION LIST",
      Materials,
      "goods",
      { sub: q.goods.length + " 项物料　/　单场用量" },
    ],
    [
      "项目报价与预算",
      "COST ESTIMATE",
      Pricing,
      "cost",
      { sub: q.list.length + " 个计价项目　/　人民币元　/　" + (q.tax == null ? "税额待确认" : "未税 " + cash(q.net) + "　税率 " + q.rate + "%　税额 " + cash(q.tax)) },
    ],
    [
      "定稿确认清单",
      "PROJECT REVIEW",
      Handover,
      "end",
      { sub: "待确认　/　主办方与执行方" },
    ],
  ];
  if (d.enters)
    pages.splice(6, 0, [
      "中央通道的分时使用",
      "MOVEMENT STUDY",
      PhaseStudy,
      "flow",
      { sub: "分时动线示意　/　非设备导航路径" },
    ]);
  for (let i = 8; i < g.zones.length; i += 13) {
    pages.push([
      "附表 · 点位坐标 " + num(1 + (i - 8) / 13),
      "COORDINATES",
      Appendix,
      "appendix",
      { zones: g.zones.slice(i, i + 13), sub: "续第 04 页　/　单位 m" },
    ]);
  }
  return pages;
}

export const Proposal = React.memo(
  React.forwardRef(function Proposal({ p }, ref) {
    const data = useMemo(() => proposalData(p), [p]);
    const pages = useMemo(() => chapters(data), [data]);
    const dialog = useRef(null);
    useImperativeHandle(
      ref,
      () => ({ show: () => dialog.current.showModal() }),
      [],
    );
    const renderPage = (page, index) => (
      <Sheet
        key={index}
        page={page}
        index={index}
        count={pages.length}
        data={data}
      />
    );
    return (
      <>
        <div className="paper bk-book">{pages.map(renderPage)}</div>
        <Preview
          ref={dialog}
          pages={pages}
          name={p.name}
          renderPage={renderPage}
        />
      </>
    );
  }),
);
