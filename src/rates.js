// Local only. Match the unit price basis to the open quotation. Never interpret an empty cell as zero.
export function rateTemplate(list) {
  return "\uFEFF物料编号,项目,单位,含税单价（元）\r\n" + list.filter(v=>!v.supplied)
    .map(v=>[v.id,v.name,v.unit,v.price??""].join(",")).join("\r\n");
}
export function readRates(text, list, kind = "gross"){
  const rows=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(s=>s.trim())
    .map(row=>row.split(/[,\t]/).map(v=>v.trim().replace(/^"(.*)"$/, "$1")));
  const label = kind === "net" ? "未税" : "含税";
  if(rows.shift()?.join(",")!=="物料编号,项目,单位,"+label+"单价（元）") throw Error("请选择与当前"+label+"单价口径一致的价格表。");
  const prices={};
  for(const [id,name,unit,value,...extra] of rows){
    const line=list.find(v=>v.id===id && !v.supplied);
    if(!line || line.unit!==unit || line.name!==name || extra.length || Object.hasOwn(prices,id))
      throw Error("请核对价格表编号、名称和单位，不能重复或加入自带物料。");
    if(value==="")continue;
    if(!/^\d{1,7}(\.\d{1,2})?$/.test(value)||Number(value)>9999999)throw Error(name+" 的单价格式有误。");
    prices[id]=Number(value);
  }
  if(!Object.keys(prices).length)throw Error("没有可用的单价，请先填写价格表。");
  return prices;
}
