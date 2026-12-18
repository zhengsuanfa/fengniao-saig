import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, isQuickEdit, interpret } from "../src/engine.js";

test("普通文字和带参数的咨询均走对话", () => {
  for (const input of [
    "你好", "只回复 SAIG OK", "预算 9 万够吗", "有 80 人来，如何安排动线？",
    "主屏 8×4 好看吗", "如果取消签到台能省多少", "对调两侧有哪些风险",
    "预算 9 万，帮我分析", "我想了解五彩斑斓的黑", "每排 16 人合适吗",
  ]) assert.equal(isQuickEdit(input), false, input);
});

test("只有完整快捷指令走本地修改", () => {
  for (const input of [
    "主屏改为 8×4", "人数改为 80 人", "预算 9 万", "取消签到台",
    "对调两侧", "每排 16", "通道宽 2 米", "预算改成9万，人数改为80人",
  ]) {
    assert.equal(isQuickEdit(input), true, input);
    assert.ok(Object.keys(interpret(input, initial()).edits).length, input);
  }
});
