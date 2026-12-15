---
title: Agentic Memory：让 Agent 自己管长期和短期记忆
en: Agentic Memory: Learning Unified Long-Term and Short-Term Memory Management for Large Language Model Agents
order: 7
date: 2026-11-02
venue: ACL 2026
link: https://arxiv.org/abs/2601.01885
linkLabel: arXiv 2601.01885
summary: 把长期记忆和短期记忆的操作做成六个工具交给 Agent 自己调用，再用三段式强化学习把终局奖励回传到每一次记忆决策，五个长程 benchmark 上平均分最高。
tags: Agent 记忆, 强化学习, 论文
---

## Motivation

**1. 长期记忆（LTM）和短期记忆（STM）是彼此独立的**

**{orange:LTM 和 STM 实际上是}{green:相互依赖}{orange:的，而现有方法通常独立优化和管理它们}**

- LTM 需要通过 STM 中的实际任务不断被更新
  - {gray:举个例子，当前会话在执行网页搜索任务时，总结出调用某 API 的经验，随后将其写入 LTM}
- STM 需要 LTM 补全缺失的上下文
  - {gray:举个例子，新会话中用户说继续昨天的工作}

**2. 记忆管理依赖启发式规则**

**{orange:固定的规则存在局限}**

- {gray:举个例子，规则要求每隔 10 轮对话总结一次；这可能会出现某段信息非常重要，却因为没有触发总结而丢失}
- **记忆的构建是割裂的**：{red:早期存了什么和后面怎么推理只有松散的耦合，学习信号接不上}

## Approach

**1. LTM 和 STM 联合管理**

**2. Agent 自己决定采取什么记忆管理操作**

- **把 LTM 和 STM 的基本操作抽象成工具，供 Agent 自己调用**
  - 六个记忆工具：{green:ADD、UPDATE、DELETE 改长期记忆}，{blue:RETRIEVE、SUMMARY、FILTER 管当前上下文}
  - {red:存什么、什么时候取、什么时候压缩，都由 LLM 自己决定}
- **通过强化学习，让 LLM 学会什么情况下用什么工具**
  - 三段式 rollout：{gray:第一段在闲聊里识别值得存的信息写进 LTM；第二段清空上下文、保留 LTM 并注入无关的干扰消息；第三段给出需要两者配合的任务}
  - Step-wise GRPO：{red:终局奖励在同组 rollout 内归一化后回传到轨迹的每一步，让最终结果监督前面每一次记忆决策}

## Evaluation

- 五个长程 benchmark：ALFWorld、SciWorld、PDDL、BabyAI、HotpotQA；只在 HotpotQA 训练集上做 RL，直接在全部数据集上评测
- 两个底座模型上的平均分都是最高：Qwen2.5-7B-Instruct 41.96%，Qwen3-4B-Instruct 54.31%
- 相对无记忆分别提升 {orange:49.59% 和 23.52%}，比最好的基线高 4.82 和 8.57 个百分点
- RL 相对不做 RL 的版本贡献 8.53 和 8.72 个百分点
- 存下来的记忆质量最高（MQ 0.533 和 0.605），上下文 token 用量比用 RAG 顶替 STM 工具的变体少 3.1% 和 5.1%
- RL 之后 Agent 明显更倾向于多写记忆、少做检索

## 启发

- 把记忆操作做成工具，再让终局奖励回头监督每一次记忆决策，比把记忆规则写死在流程里更灵活
- 长期记忆和短期上下文互相依赖，压缩的时候不能只留结论
- 放到 MetaInfer 上：把子树压成报告时，除了结论还要留会影响下一步判断的细节
- 「当初没存某条证据」可以成为超时善后里一类可归因的失败
- 前提是有一条能判断记忆操作好坏的终局信号；它的训练依赖 HotpotQA 的支撑事实标注，我们没有这类标注
