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

Agent 用工具完成任务是一个多阶段的链条：Planner 把任务拆成子目标，Selector 决定这一步调哪个工具，Caller 照工具文档构造参数并发起调用，Synthesizer 把工具返回的结果合成最终答案。EvoTool 要优化的就是这四个环节各自的说明，也就是 prompt、工具模板这类可编辑的文字，模型权重全程冻结。

## 问题

任务失败时，Agent 只看得到最终的一个失败信号，不知道是哪个环节出的错。反馈要到整条轨迹结束才出现，而长链条里一个环节的错误会一路传到后面：Selector 选错工具，Caller 的参数和 Synthesizer 的答案就都跟着错，最后只剩一个 0。这就是 credit assignment 问题。

## 现有方法怎么解决

现有做法大致分三类。最早是手写的 prompting 模式，比如 ReAct、CoT、Plan-and-Solve，策略靠人设计、不会自己变。之后是 monolithic optimization，把整个 agent prompt 当成一个整体做黑盒搜索，OPRO、PromptBreeder、EvoPrompt 属于这一类。另一类是 single-aspect optimization，只优化其中一个环节：AdaPlanner 只改 planning，DRAFT 和 EasyTool 改工具选择与调用，AnyTool 改选择和答案合成。

## 现有方法的不足

两类自动优化都绕不开「谁该负责」。整体优化把不同环节的行为搅在一起，修好一个错误可能弄坏另一个能力；单环节优化则忽略了错误会跨环节传播。回到刚才的例子：如果真正出错的是 Selector，整体优化可能连本来正确的 Planner 和 Caller 一起改掉，而只优化 Caller 又完全碰不到 Selector 的问题。

## 论文的方法

EvoTool 的思路是先归责，再只改一处。它先从执行轨迹里抽出结构化的诊断事件，比如工具选得对不对、参数是否合法、工具执行结果如何、最终答案有没有依据，然后交给一个 Blamer LLM 给四个模块各打一个 0 到 1 的责任分，取分数最高的那个当修改目标。接着 Mutator LLM 读失败轨迹和这个判断，写一段自然语言的批评，只改被归责的那个模块的说明，另外三个模块原封不动；改完的子策略只有在这一小批任务上比父策略更好才进入种群。

选父策略时也不看平均分，而是看谁在留出集上赢过别人：只要某个候选在至少一个任务上拿到最高分就留下，下一轮按它赢的次数决定被抽中的概率，避免种群过早收敛到单一策略。

## 实验与结果

实验在 ToolBench、RestBench、τ-Bench、BFCL 这几个 benchmark 上做，底座换过两种模型，对照的是 DRAFT、EvoPrompt 这类只优化一个环节，或者把整个 agent prompt 当黑盒搜索的基线。EvoTool 在两种底座上的总体平均都高于最强基线，平均高出 5 分以上，差距在长程、有状态的 τ-Bench 上最大，DRAFT 和 EasyTool 这类只改一处的基线在那里掉得最多。论文还报告它在拿到同样分数的前提下花的 token 更少，学到的策略也能跨数据集、跨模型迁移。

## 对 MetaInfer 的启发

这篇论文最值得借鉴的是「先归责、再只改一处」，以及用轨迹里的中间信号而不是最终成败。MetaInfer 的 gc 现在是在超时终止之后做 postmortem，L0 branch 把子树压成 BranchReport，两处拿到的都是结果；可以学 EvoTool 从节点事件里抽出结构化诊断，让 postmortem 给出哪个环节该负责的证据指针。另一个可借的是多样性选择：curator 现在按相似度去重、只提名，也许可以改成按「在哪些任务上赢了」来保留互补的分支方向。风险在于归责本身是 LLM 的判断，归错了就会把修改引到错误的部件上，所以证据指针得能校验。
