# attention-trainer 项目总览

更新时间：2026-11-22

## 项目定位

一个 React 专注力训练 Web 应用，包含舒尔特方格、N-Back 和 Stroop 三个认知训练范式。
区别于常见训练小工具的地方是每个范式都按实验定义计算指标，输出可横向比较的数值。

面向公开展示的作品，测量口径与已知边界的说明见 [README](./README.md)，
维护规则见 [AGENTS.md](./AGENTS.md)，进度与验证记录见 [ROADMAP.md](./ROADMAP.md)。

## 技术栈

- React 18（Hooks）
- 原生 CSS（变量 + 响应式布局，零 UI 框架）
- Web Audio API 合成音效，无外部音频文件
- Jest + React Testing Library
- GitHub Actions 自动部署到 GitHub Pages

## 主要文件

| 路径 | 说明 |
| --- | --- |
| `src/scoring.js` | 评分与测量口径，全部为纯函数：正态分位数、d′、干扰效应、分档 |
| `src/scoring.test.js` | 评分口径单元测试 |
| `src/AttentionTrainer.jsx` | 三个训练模块与控制台界面 |
| `src/AttentionTrainer.css` | 样式 |
| `src/AttentionTrainer.test.js` | 交互与无障碍测试 |
| `public/manifest.json` | web app manifest |

## 三个模块的指标

| 模块 | 主要指标 |
| --- | --- |
| 舒尔特方格 | 每格用时、错误点击数、错误率；历史最佳只统计零错误轮次 |
| N-Back | 命中率、虚报率、敏感度 d′，并区分超时未答与答错 |
| Stroop | 干扰效应（不一致减一致的平均反应时）、判断准确率 |

## 运行方式

```bash
npm install
npm start
npm test
npm run build
```

## 维护重点

- 评分口径改动的同步范围：`scoring.js`、`scoring.test.js`、README 的测量口径表格。
- 界面文案只能描述观测到的行为数据，不得对个人能力或健康状况下结论。
- 提交前跑通 `npm test` 与 `npm run build`，构建不得有 warning。
- 线上为 `/attention-trainer/` 子路径，本地验证需挂到同一子路径下。
