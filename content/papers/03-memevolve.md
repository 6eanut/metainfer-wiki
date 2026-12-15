---
title: MemEvolve：让记忆系统连同它的架构一起进化
en: MemEvolve: Meta-Evolution of Agent Memory Systems
date: 2026-10-26
order: 3
venue: arXiv 2025
link: https://arxiv.org/abs/2512.18746
linkLabel: arXiv 2512.18746
summary: MemEvolve 把记忆系统拆成 encode、store、retrieve、manage 四个模块，用「诊断、再设计」的外层循环让 LLM 修改记忆架构本身；在四个 agentic benchmark 上最多提升 17.06%，进化出的架构还能跨任务、跨模型、跨框架迁移。
tags: 记忆系统, 自进化, 论文
---

## Motivation

记忆系统的作用：Agent 从过去的任务执行中学习经验，避免在处理相似任务时重复犯错。

{gray:比如，Agent 需要查找某篇论文的作者信息：}

- {gray:在第一次执行过程中，Agent 可能会走各种弯路，最终成功查找到作者信息}
- {gray:如果没有记忆系统，当 Agent 下一次需要找另一篇论文的作者时，仍然可能重复相同的错误，浪费大量搜索和验证步骤}
- {gray:但如果存在记忆系统，Agent 就可以把第一次任务中的成功经验记录下来，再次遇到类似任务时就可以利用这条经验，所以可以更高效地完成任务}

通过不断积累和利用任务经验，让 Agent 在后续任务中表现更好的方式是 work 的。

但是，这种方法有一个局限：**{orange:虽然记忆内容会随着任务不断更新，但是负责生成和使用记忆的机制通常是预先设计且固定的。}**

{gray:举个例子：}

- {gray:一个记忆系统可能规定，每次任务完成后，都让 LLM 从执行轨迹中总结三条 Tips，存入记忆库}
- {gray:当 Agent 执行不同任务时，生成的 Tips 内容不同，但「始终总结三条 Tips」这一机制是固定的}

**然而，不同任务对记忆的表示形式和使用方式可能有不同的需求，不存在一种对所有类型任务最优的{orange:固定记忆结构}。**

{gray:比如：}

- {gray:对于数学推理任务：记忆生成更适合总结为 Tips，比如「平方后必须验根」；使用更适合检索相关 Tips}
- {gray:对于网页搜索任务：记忆生成更适合总结为可复用的脚本，比如把调用流程封装为脚本；使用时直接调用脚本}

所以，记忆系统的内容不仅需要不断更新，{red:其架构也需要不断更新}。针对不同的任务，应该有不同的记忆架构。

## Approach

MemEvolve 把记忆系统拆成四个模块，论文把十二个有代表性的系统统一重实现进 EvolveLab。{red:外层循环改的是架构本身，不只是记忆内容}。

- 初始化一个记忆架构
  - {green:encode}：{gray:从任务轨迹中总结 tips}
  - {green:store}：{gray:存入数据库}
  - {green:retrieve}：{gray:通过语义相似度检索}
  - {green:manage}：{gray:定期清理记忆}
- 让 Agent 执行一批任务
  - {blue:任务是否成功}
  - {blue:任务执行成本}
  - {blue:任务执行时间}
  - {blue:任务执行轨迹}
- LLM 诊断任务执行情况，更新记忆架构
  - {gray:比如在网页搜索任务中，Agent 虽然记住了「使用 API」的 Tip，但仍然需要反复探索具体的 API 调用方法}
  - {gray:于是 LLM 提出建议：encode 从总结 tips 改为提取可复用的 skill，retrieve 从检索文字 tips 改为匹配可执行的 skills}
- 测试新的架构，保留表现好的
  - {gray:按成功率、成本、延迟做非支配排序，每轮只保留排第一的架构，扩展出 3 个变体，共跑 3 轮}

## Evaluation

- 记忆系统先在较简单的 TaskCraft 上进化出来，然后固定住直接用
- Flash-Searcher 上 GAIA 73.33、xBench 74.00、WebWalkerQA 74.71，三个数据集都是表内最高
- API 成本和无记忆基线持平：{gray:GAIA 0.085 对 0.086}
- {red:换成 Kimi K2 时在 WebWalkerQA 上提升 17.06%}
- 三个 benchmark 上稳定提升 3.54% 到 5.0%；ExpeL 在三个 benchmark 上都低于无记忆基线

## 启发

- Agent = Harness + {green:LLM}，Harness = {green:Skills} + {green:Tools} + {green:Middleware} + {green:Memory} + …
- Agent 的每个{green:组件}都可以对不同的下游任务做定制，模型、硬件和推理框架的适配优化工作是我们关注的下游任务
- AHE 在 Memory 方面的自进化方法
- 放到 MetaInfer 上：专家上下文怎么组织、怎么取、怎么压缩也可以按「诊断、再设计」的方式改，在固定接口内改，用成功率、成本和延迟排序保留好的
- 前提是先划清边界：什么可以进化，什么必须由确定性代码守住
