---
title: RSI Tax：递归自我改进什么时候不划算
en: The RSI Tax: When Recursive Self-Improvement Is Not Worth the Cost
order: 14
venue: arXiv 2026
link: https://arxiv.org/abs/2611.13524
linkLabel: arXiv 2611.13524
summary: 把自我改进过程花的 token 也记进总账后，一个只改一份 2048 token 笔记的简单基线在准确率上追平或超过三种主流 RSI 方法，同时少用约 66% 到 71% 的 token。
tags: 自我改进, Agent, 论文
---

## 背景

LLM Agent 在持续使用中会碰到同一个仓库或同一个应用里的相关任务，把流程和失败教训留下来可以减少后面重复探索。

- **递归自我改进（RSI）**：{gray:用任务经验更新 Agent 带进后续任务的持久状态，模型权重不动}
  - {green:维护记忆或技能}：{gray:ReasoningBank 从完成的轨迹里抽策略，EvoSkill 搜索可复用的技能目录}
  - {blue:改 harness}：{gray:指令、工具接口和控制代码；GEPA 用执行反馈优化指令，Meta-Harness 搜索控制器代码，RRSI 和 HarnessPro 在选 harness 时把执行成本也考虑进去}

## 问题

自我改进本身有成本，{red:每次更新在它对后面任务的价值显现之前就已经把 token 花掉了}。

- 任务执行本身的 token 需求在任务、运行和模型之间差别很大
- 真正的权衡是：{red:能力增益对不对得上「更新花的钱加执行花的钱」}
- 论文把这个更新过程的 token 成本叫 RSI Tax
- HarnessPro 和 RRSI 已经把执行成本写进了选择目标：{gray:但都没有同时优化「拿到一次更新要花多少」和「服务后续任务流的预期成本」}

## 现有方法的局限

评测协议大多把更新当成免费的或者固定的开销。

- **ReasoningBank**：{gray:在相邻任务之间更新记忆}
- **EvoSkill 和 RRSI**：{gray:先在固定任务集上优化技能或 harness，再到留出任务上测}
- **EvoTest**：{gray:在同一游戏的重复 episode 上评估适应}
- **ServeLearnBench**：{gray:把学习调用也算进资源}
- **一旦把 RSI Tax 记进总账，结论可能反转**：{gray:DeepSeek 的终端任务流上，Meta-Harness 的任务执行 token 比 SRN 少（184.13M 对 214.37M），但 578.45M 的 RSI Tax 把总量推到 762.57M，SRN 只有 214.65M，准确率反而略低（77.5% 对 78.7%）}
- **{orange:只看执行成本会选错方法}**

## SRN 和 RSI Tax

SRN 是一个低成本基线，RSI Tax 是记账口径。

- **SRN 每完成四个任务更新一次**
  - {gray:用官方的标量结果挑出失败任务}
  - {gray:只改一份不超过 2048 token 的笔记，不做候选搜索、候选验证和检索搜索}
  - {gray:笔记直接进后续任务的上下文}
- **模型调用分成两类**：{gray:任务执行调用和自我改进调用，后者全部记入 RSI Tax，哪怕这次更新最终没被采纳}
- **RSI Tax 拆成三块**
  - 验证：{gray:在已完成的支撑任务上评估当前状态或候选}
  - 探索：{gray:额外的 rollout、提案生成、轨迹判断}
  - 写入：{gray:真正改 harness、技能、笔记或记忆}
  - {gray:每笔开销还记录它对应的状态或产物后面有没有被用到}

## 实验评估

实验在 SWE-Chain-Evo 的仓库任务流和 Terminal-Bench 2.1 的终端任务流上做，对照是 Meta-Harness、EvoSkill、RRSI 和不做适应的 Static。

- **{red:SRN 在四个设置里三个准确率最高}**：{gray:剩下一个与 EvoSkill 打平}
- **总 token 比 Meta-Harness、EvoSkill、RRSI 少 66% 到 71%**：{gray:相对 Static 准确率更高，token 只略多一点}
- **三种 RSI 方法的 RSI Tax 都超过了任务执行成本**：{gray:其中验证占 74.8% 到 93.6%}
  - {gray:被评测的 RSI 方法里，有 23.7% 到 63.6% 的 RSI Tax 对应的产物在观察期内没有被后续任务用到}

## 启发

- **{orange:改进自己的开销}也要记进总账，并拆开看**
- 专家的激活、提案校验、curator 的相似度比对都是 token 开销，可以按验证、探索、写入三类分桶记账
- 再统计有多少比例的提案最终没被任何节点采用，据此决定哪些角色该降频
- 验证占大头：提案的校验和 claim 的证据核对就是验证成本，削减它们比削减 worker 的执行预算更划算
- 风险：这些归因只是描述性的，「没被用到」不等于「可以删掉」，只能用来调整预算
