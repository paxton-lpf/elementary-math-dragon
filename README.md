# 小火龙数学成长站

小学 1–3 年级的静态学习站。星星、打卡、自由口算、拼音、英语、方程和数字华容道都还在。在这之上按年级和上下册安排「今日冒险」，用知识点记录掌握，家长报告里写出具体的薄弱知识点。自由口算的简单 / 进阶 / 挑战也按当前册次切换，避免高年级反复刷低年级的 10 以内题目。

没有后端，没有账号，不做 4–6 年级。进度在这台设备的 `localStorage`（键名仍是 `mathdragon_v1`）。旧的同步码可以导入，缺的新字段会忽略。

## 本地打开

在仓库根目录：

```bash
python3 -m http.server 8000
```

浏览器打开 http://localhost:8000 。链接和脚本都是相对路径，放到 GitHub Pages 的项目子路径下也可以。这个仓库本身不部署网站。

## 测试

```bash
node tools/test-knowledge.mjs
node tools/test-questions.mjs
node tools/test-levels.mjs
node tools/test-data.mjs
node tools/test-worksheet.mjs
```

`tools/test-sync.mjs` 用无头 Chrome 或 Edge 走一遍旧的同步流程。需要先 `npm install`。Linux 和 Windows 的浏览器路径都认。

## 重建 1–3 年级知识包

公开数据仓库 [cn-math-taxonomy](https://github.com/xiaoyang111222/cn-math-taxonomy) 只在构建时读取，不要把整库或完整 `questions.json` 放进本站。请检出标签 `v2026.12.11`，不要用浮动的 `main`。

```bash
node scripts/build-knowledge-pack.mjs \
  --source /path/to/cn-math-taxonomy/data \
  --grades 1,2,3 \
  --out data/knowledge \
  --source-version v2026.12.11 \
  --source-commit 6361d637dbcfd1bfb0aa5e70828639911f6b50a1 \
  --generated-at 2026-12-16
```

提交的只有 `data/knowledge/` 里的精简包。

## 上游和许可
- 非常感谢 mathdragon-evolution 和 cn-math-taxonomy 两个仓库作者的贡献，本项目是在二者的基础上做了功能融合。
- 玩法与程序来自 [mathdragon-evolution](https://github.com/moshowgame/mathdragon-evolution)（小火龙，Moshow郑锴），MIT。基线提交 `71be7db4646d45eb0ef365496431e10a0021e6a0`。这段历史在本仓库里，之后可以 `git fetch upstream && git merge upstream/main`。原来的说明在 `docs/mathdragon-README.md`。
- 知识点、先修关系和题目来自 cn-math-taxonomy，标签 `v2026.12.11`，提交 `6361d637dbcfd1bfb0aa5e70828639911f6b50a1`，CC BY-NC 4.0。题目由 AI 生成，未经教师审核，不能代替教材。章节名称是人教版图谱字段。

两份许可叠在一起，本站只做非商业学习。详见 `NOTICE.md`。

## 这一版的数量

钉住的 `v2026.12.11` 里，1–3 年级是 **154** 个知识点、**243** 条先修（硬 205、软 38）、**616** 道题，每个知识点 4 道题。和功能方案里写的 1–3 年级数量一致。

方案里的全库 4422 个知识点、7077 条边、17856 道题，是 2026-12-16 前后更新过的快照，不是这个标签。标签上的全库是 4412 个知识点、7068 条边。本站不发布全库。

## 和方案文字不完全一样、以数据为准的地方

- 知识点名字是「2～6的乘法口诀」，中间没有空格。
- 这一版题目有 `hideChoiceText` 和 `accept`，没有 `max_items`、`single_value`、`unordered`。打包时去掉 `verify`。
- 原来的答题页用 `Number()` 比较选项，选择题和分数会判错。知识点题改为按文本和 `accept` 判分。自由口算的答案仍是数字。
- 原页面引用了百度统计，会报到原作者的账号。儿童站点不保留这段脚本。
- 掌握状态按方案先看「做满 4 题且正确率至少 80%」。达到之后，即使最近两题错了，状态仍是已掌握。要不要先去探路，另看这一轮有没有连续错两题，或整轮正确率是否低于 50%。
