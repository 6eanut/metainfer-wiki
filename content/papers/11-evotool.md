---
title: EvoTool：把工具调用拆成四个模块，只改出错的那一个
en: EvoTool: Self-Evolving Tool-Use Policy Optimization in LLM Agents via Blame-Aware Mutation and Diversity-Aware Selection
date: 2026-11-09
order: 11
venue: arXiv 2026
link: https://arxiv.org/abs/2603.04900
linkLabel: arXiv 2603.04900
summary: EvoTool 把 Agent 的 tool-use 策略拆成 Planner、Selector、Caller、Synthesizer 四个模块，用执行轨迹判断哪个模块该为失败负责，然后只改那一个，在四个 benchmark 上平均比最强基线高 5 分以上。
tags: tool-use, 自我进化, 论文
---

## 背景

Agent 的 tool-use 是一个复杂的多阶段过程，容易出错。

- **Planner**：{gray:如何拆解任务、规划执行步骤}
- **Selector**：{gray:应该选择哪个工具}
- **Caller**：{gray:如何构造参数、调用工具}
- **Synthesizer**：{gray:如何根据工具返回结果生成最终答案}
- {gray:EvoTool 优化的是这四个环节各自的说明，模型权重全程冻结}

## 观察

每个环节并非独立，{red:一个环节出错可能导致后续环节出错}。

- {gray:Selector 选错工具，Caller 的参数和 Synthesizer 的答案都跟着错，最后只剩一个 0}

## 问题

Agent 执行任务失败后，难以确定哪个环节出错。

- **反馈稀疏**：{red:反馈要到整条轨迹结束才出现，Agent 只看得到最终的一个失败信号}
- **归责困难**：{gray:长链条里错误会跨环节传播，这是 credit assignment 问题}

## 现有方法的局限

两类自动优化都绕不开「谁该负责」。

- {green:Monolithic Optimization}：{gray:把整个 tool-use 作为整体优化}
- {blue:Single Aspect Optimization}：{gray:只优化某个环节}
- 举个例子：{gray:假设 Agent 是因为 Selector 选择了错误的 Tool 导致任务失败}
  - {gray:如果整体优化，可能连原本正确的 Planner、Caller 都被修改}
  - {gray:如果只优化 Caller，就可能完全无法解决 Selector 的问题}

## EvoTool

先归责，再只改一处。

- **模块化**：{gray:把 Tool-use 拆成 Planner、Selector、Caller、Synthesizer}
- **错误归因**：{gray:根据执行轨迹判断哪个模块导致了任务失败}
  - {gray:从轨迹里抽出结构化的诊断事件，交给 Blamer LLM 给四个模块各打一个 0 到 1 的责任分，取分数最高的那个当修改目标}
- **针对性进化**：{red:只修改发生问题的模块，避免影响其他模块}
  - {gray:Mutator LLM 读失败轨迹和这个判断，写一段自然语言的批评，只改被归责的那个模块的说明，另外三个模块原封不动}
  - {gray:改完的子策略只有在这一小批任务上比父策略更好才进入种群}
- **多样性选择**：{gray:维护不同的候选策略，避免过早收敛到单一策略}
  - {gray:不看平均分，看谁在留出集上至少一个任务里拿到最高分；下一轮按赢的次数决定被抽中的概率}

## 实验评估

四个 benchmark，两种底座模型。

- **GPT-4.1**：{orange:总体平均 70.6，比最强的单环节基线 DRAFT 高近 6 分，比最好的整体优化基线 EvoPrompt 高约 7 分}
- **Qwen3-8B**：{orange:总体平均 57.0，比第二名高 5.2 分}
- **长程有状态的 τ-Bench**：{gray:DRAFT 和 EasyTool 掉到 38.8 和 40.6，EvoTool 到 52.0}
- **消融**：{gray:随机选修改目标的变体平均分 39.5，比不优化的静态策略 48.6 还低}

## 启发

- **先归责、再只改一处，比整体搜索更容易收敛**
- 归责用的是轨迹里的中间信号，不是最终成败
- 放到 MetaInfer 上：节点事件里可以抽出结构化诊断，让超时之后的复盘给出哪个环节该负责的证据
- 候选可以按「在哪些任务上赢了」来保留互补的分支方向，而不是只按相似度去重
- 前提是归责的判断可以校验，归错了就会把修改引到错误的部件上
