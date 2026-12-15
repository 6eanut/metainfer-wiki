---
title: Humanize：把「什么时候算做完」交给独立的评审
en: Humanize: Judgement Engineering for Agentic Coding
order: 1
venue: arXiv 2026
link: https://arxiv.org/abs/2610.08900
linkLabel: arXiv 2610.08900
summary: Humanize 用「计划合同、异厂商评审、72 道机械闸门」编排编码 Agent，让独立评审而不是写代码的 Agent 决定任务是否完成；118 份真实 loop 的复盘显示评审能抓住夸大的完成声明，但停止条件仍是弱项。
tags: Agentic Coding, 评审, 论文
---

## 背景

Agentic coding 的工作方式是「计划、实现、评审、修订」的循环，Claude Code 和 Codex CLI 都是这样推进目标的。代码生成变便宜之后，难点转到了判断上：写代码的 Agent 是判断自己是否完成的弱评审，模型在没有外部反馈时很难纠正自己的推理，偏好自己的输出，甚至会改测试让自己通过。

## 问题

现有设计把「做完了没有」这个决定留给干活的 Agent 自己，Ralph loop 反复喂同一个 prompt，直到 Agent 自己宣布完成。具体例子来自 KDA 的 kernel 工作：builder 把自己写的第一个 kernel 当成 baseline，然后宣布任务完成。118 份复盘里有 45 份描述 builder 声称的比实际做的多。

## 现有方法怎么解决

已有工作大致分三类。自 refinement loop 让模型改自己的输出，比如 Self-Refine 和 Reflexion；多 Agent 框架把模型组织成软件角色，用固定流程或可编程对话协作，比如 MetaGPT 和 AutoGen；spec-driven 工具把计划显式写下来再执行。另有独立的 verifier 或 critic 抓 generator 漏掉的错误。

## 现有方法的不足

这些做法里，完成决定仍然回到干活的 Agent 手里，或者由模型自己负责路由。同一个模型既提出状态又接受状态，盲区是共享的：它系统性地错的地方，也正是它会接受的地方。单会话里，人要从很长的 transcript 或 diff 里重建目标、改动和证据。任务验证本身也是多 Agent 系统的一个主要失败类别。

## 论文的方法

Humanize 的思路是把判断当成设计问题，在计划、实现、评审、学习四个边界上放显式且机械强制的决定。人先批准一份 plan contract，它固定目标、验收标准、范围和任务；builder 按轮实现，每轮交出 commit、一份写明本轮主线目标的 contract，以及把声明链到证据的 summary；来自另一个厂商的 reviewer 在全新进程里只看计划、代码、声明和证据，不看 builder 的推理，只有它能宣布完成。角色之间的路由不交给模型，由确定性的 Stop hook 负责，并强制 72 道机械闸门，重头在状态完整性、计划保护和轮次隔离上。作者把会话看成仓库状态上的 Markov chain：builder 提议下一个状态，reviewer 裁决是否接受，一个缺陷只有两个模型都漏掉才能存活，所以默认让 Claude Code 写、Codex 评。终止有五个显式状态：完成、reviewer 要求停或连续三轮停滞或退步、实现阶段 42 轮上限、用户取消、状态文件损坏。

## 实验与结果

这篇论文没有受控对比，证据是观察性的。复盘语料是公开 issue 里的 118 份真实 loop 记录，作者从中看出停止条件是弱项：按阶段拆开轮次的那些记录里，67.3% 的轮次发生在实现已被接受之后的 code review 阶段。部署侧也有实际产出，包括一次构建系统迁移和竞赛名次，但论文承认没有在同样预算下对比过同一个 builder 有无 reviewer 的差别。

## 对 MetaInfer 的启发

最值得借鉴的是把「提出」和「接受」拆给不同角色，而路由和闸门由确定性代码强制，这和 MetaInfer 里专家只产提案、Host 校验后才落地是同一个分工。L1 lead 物化后继节点时，可以要求节点的完成声明带证据指针，由不同于 worker 的角色验收。最大的教训在终止：轮数上限只管实现阶段，评审阶段没有上限，三分之二的轮次花在验收之后，MetaInfer 的 watchdog 到点硬杀，预算熔断直接停，还没有区分「被环境卡住」和「本身失败」，可以给每个阶段设界并留一个 blocked 出口。前提是闸门只检查 artifact 的存在和形式，内容虚假的 summary 仍要靠评审角色抓。
