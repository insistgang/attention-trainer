# attention-trainer · 项目规则

专注力训练 React 应用。测量口径集中在 `src/scoring.js`，界面在
`src/AttentionTrainer.jsx`。进度与验证记录见 `ROADMAP.md`。

## 定位

面向展示的作品，核心卖点是**每个训练范式都按实验定义计算指标**，
而不是只显示一个笼统的分数。改动时优先保持这个定位。

## 硬约束

- **不改口径含义**：`scoring.js` 里的分档阈值、指标定义若要调整，
  必须同步更新 `scoring.test.js` 与 README 中的「测量口径」表格。
- **不做无依据的宣称**：界面文案只能描述本次练习观测到的行为数据
  （用时、错误、反应时），不得出现「神经反应极为敏锐」「绝对免疫」
  这类对个人能力或健康状况下结论的表述。改文案前先读 `scoring.js` 的注释。
- **区分「未作答」与「答错」**：这两者在 N-Back 中走不同的统计路径，
  合并会直接改变 d′ 的含义。
- **数据只在本地**：训练记录只写 `localStorage`，不引入任何上传接口。

## 约定

- 评分逻辑一律放 `src/scoring.js`，保持纯函数，不依赖 React。
- 组件内不写新的计算逻辑，只调用 `scoring.js` 的导出函数。
- 时间戳统一用 `scoring.js` 的 `makeTimestamp()`，字段名用 `clockTime`
  而非 `time`（`time` 在历史记录里表示训练用时秒数）。
- 提交前必须跑通 `npm test` 与 `npm run build`，构建不得有 warning。

## 验证入口

```bash
npm test          # 单元测试
npm run build     # 生产构建
```

线上站点为 `/attention-trainer/` 子路径，构建依赖 `package.json` 的
`homepage` 字段，验证时本地服务需挂到该子路径下。

## 边界

- 分档参考区间取自公开教科书的常见表现，是量级参照，不是诊断标准。
- 单轮试次量小，指标属粗略估计，只用于观察自身趋势。
- 仓库保持公开，`master_profile` 一类的个人材料不得进入。
