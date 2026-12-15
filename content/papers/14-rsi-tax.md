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

LLM Agent 在持续使用中会碰到同一个仓库或同一个应用里的相关任务，把有用的流程和失败教训留下来，可以减少后面重复探索。递归自我改进（RSI）就是用任务经验去更新 Agent 带进后续任务的持久状态，模型权重不动。一类 RSI 维护记忆或技能：ReasoningBank 从完成的轨迹里抽策略，EvoSkill 搜索可复用的技能目录。另一类改 harness，也就是指令、工具接口和控制代码：GEPA 用执行反馈优化指令，Meta-Harness 搜索控制器代码，RRSI 和 HarnessPro 在选 harness 时把执行成本也考虑进去。

## 问题

自我改进本身有成本。每次更新在它对后面任务的价值显现之前就已经把 token 花掉了，而任务执行本身的 token 需求在任务、运行和模型之间差别很大。所以真正的权衡是：Agent 在任务流上的能力增益，对不对得上「更新花的钱加执行花的钱」。论文把这个更新过程的 token 成本叫 RSI Tax。HarnessPro 和 RRSI 已经把执行成本写进了选择目标，但都没有同时优化「拿到一次更新要花多少」和「服务后续任务流的预期成本」。

## 现有方法怎么解决

评测协议上现有工作各有做法。ReasoningBank 在相邻任务之间更新记忆；EvoSkill 和 RRSI 先在固定任务集上优化技能或 harness，再到留出任务上测；EvoTest 在同一游戏的重复 episode 上评估适应；ServeLearnBench 把学习调用也算进资源。

## 现有方法的不足

这些协议大多把更新当成免费的或者固定的开销。一旦把 RSI Tax 记进总账，结论可能反转：论文在 DeepSeek 的终端任务流上发现，Meta-Harness 的任务执行 token 其实比 SRN 少（184.13M 对 214.37M），但 578.45M 的 RSI Tax 把总量推到 762.57M，SRN 只有 214.65M，准确率反而略低（77.5% 对 78.7%）。也就是说，只看执行成本会选错方法。

## 论文的方法

论文先给出一个低成本基线 SRN：每完成四个任务更新一次，用官方的标量结果挑出失败任务，只改一份不超过 2048 token 的笔记，不做候选搜索、候选验证和检索搜索，笔记直接进后续任务的上下文。记账上，模型调用被分成任务执行调用和自我改进调用，后者全部记入 RSI Tax，哪怕这次更新最终没被采纳。RSI Tax 再拆成三块：验证（在已完成的支撑任务上评估当前状态或候选）、探索（额外的 rollout、提案生成、轨迹判断）、写入（真正改 harness、技能、笔记或记忆），每笔开销还记录它对应的状态或产物后面有没有被用到。

## 实验与结果

实验在 SWE-Chain-Evo 的仓库任务流和 Terminal-Bench 2.1 的终端任务流上做，对照是 Meta-Harness、EvoSkill、RRSI 这三种主流 RSI 方法和不做适应的 Static。SRN 在多数设置里准确率最高，剩下一个与 EvoSkill 打平，总 token 比这三种 RSI 方法少 66% 到 71%；相对 Static，它的准确率更高，而 token 只略多一点。三种 RSI 方法的 RSI Tax 都超过了任务执行成本，其中验证占大头，还有一部分对应的产物在观察期内没有被后续任务用到。

## 对 MetaInfer 的启发

最值得借鉴的是把「改进自己的开销」记进总账并拆开看。MetaInfer 里专家的激活、提案校验、curator 的相似度比对都是 token 开销，现在和 worker 跑实验的 token 是分开算的；可以按验证、探索、写入三类分桶记账，再统计有多少比例的提案最终没被任何节点采用，对应这里的「没有后续使用」，据此决定哪些角色该降频。验证占大头也直接适用：proposal 的校验和 claim 的证据核对就是验证成本，削减它们比削减 worker 的执行预算更划算。风险是原文说明这些归因只是描述性的，「没被用到」不等于「可以删掉」，只能用来调整预算。
