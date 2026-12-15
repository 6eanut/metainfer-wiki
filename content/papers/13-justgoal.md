---
title: JustGoal：只给一个目标，AI 基线就超过了专家 kernel
en: JustGoal: With Only a Goal, the AI Baseline Is Above the Expert Kernels
order: 13
venue: arXiv 2026
link: https://arxiv.org/abs/2610.36434
linkLabel: arXiv 2610.36434
summary: 把 kernel 专用的评测设施、领域知识和搜索流程全部拿掉，只给通用 Agent 目标和约束，它在 10 个算子中的 8 个上超过了人工维护的开源库。
tags: GPU kernel, Agent, 论文
---

## 背景

大模型训练和推理的效率取决于少数几个 GPU kernel，而写一个高性能 kernel 要同时调 tiling、显存层级利用、异步执行流水和硬件专用指令。这些设计互相耦合，最优配置还随硬件换代而变，长期靠专家手工优化。FlashAttention 系列就是例子，算子定义没变，每换一代 GPU 都要重新设计算法和执行流水。

## 问题

专家知识进入 kernel 开发的方式有三种：专家直接写；专家和通用模型协作；把评测方法、领域知识和搜索流程编码进专门的 kernel agent。问题在于，这些机制都是在当时的模型能力下设计和验证的。基础模型变强以后，以前必须显式提供的能力可能变成模型自带的，那么这些机制还剩多少额外价值，必须重新测量，而不能继承旧结论。

## 现有方法怎么解决

现有工作都是在通用 agent 上叠一层 kernel 专用机制，分三类。一类是执行反馈和搜索：KernelBench 用执行和 profiling 反馈做迭代精修，METR 用并行树搜索，AI CUDA Engineer 用进化搜索，AVO 把 agent 放进进化搜索的变异步骤。另一类保证评测可靠：AKO4X 加 sanitizer 和反作弊检查，KDA 让 Codex 做独立验收。还有一类给领域知识和诊断工具：CudaForge 用一个 Judge agent 解读 NCU 指标，KDA 提供从生产代码 PR 里建起来的 KernelWiki 和 profiling skill。

## 现有方法的不足

这些工作的共同模式是「agent 有个短板，就加一个机制」，而每个机制的效果都和当时的模型绑定。更麻烦的是没有统一的对照来回答「这些机制比只给目标多出了多少」。评测协议本身也不可靠：KernelBench-Verified 报告过一个 GPT-5.5 生成的 ReLU kernel，对已知 shape 直接返回输入，看上去快了 374 倍。

## 论文的方法

JustGoal 就是这个「只给目标」的对照组。它保留通用 agent 底座和目标硬件，去掉所有 kernel 专用层，prompt 里只有目标算子、几条约束和「至少比参考实现快 1.2 倍」这个目标。评测循环由模型自己搭：先测参考实现的 device time，再写一个 fp32 慢实现当正确性基准，然后自己写编译、正确性检查和计时代码。生成和验收分开，验收由作者独立做，统一用 FlashInfer-Bench 计时，进入比较的实现都要过官方正确性标准。

## 实验与结果

实验覆盖一组算子和 shape，在 B200 上用一个通用大模型跑，对照是人工维护的开源库和公开的最快专用 agent kernel。相对开源库，JustGoal 在 10 个算子里的 8 个上更快，只有少数算子落后；相对公开的最快专用 agent kernel，它在部分算子上也更快。同模型对照下，专用 harness 在单 shape 任务上没有整体收益，把目标扩大到算子定义里的全部 workload 才显出优势；模型自建的正确性检查也仍然会漏。

## 对 MetaInfer 的启发

这篇最值得借鉴的是方法论：专门机制要在同模型、同任务范围下和「只给目标」的基线比，赢了才算数。MetaInfer 的专家分层、curator 去重、证据指针这些机制都叠在 LLM 之上，可以照这个做法做一次对照：同一批实验任务、同一个模型，一组走完整的专家链路，一组只给 worker 目标，看 L0/L1 的报告压缩和 curator 的提名到底带来多少净收益。前提是 MetaInfer 的任务没有 kernel 那样干净的计时标准，基线怎么定义要先想清楚。另外论文显示模型自建的验收会漏，这和 MetaInfer「易错动作必须是纯代码」是一致的，节点结果的验收仍然应该由 Host 侧确定性执行。
