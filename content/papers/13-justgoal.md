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

GPU kernel 的性能决定大模型训练和推理的效率，而写一个高性能 kernel 长期靠专家手工优化。

- **设计空间互相耦合**：{gray:tiling、显存层级利用、异步执行流水、硬件专用指令要一起调}
- **最优配置随硬件换代而变**：{gray:FlashAttention 的算子定义没变，每换一代 GPU 都要重新设计算法和执行流水}

## 问题

专家知识进入 kernel 开发有三种方式，这些机制都是在当时的模型能力下设计和验证的。

- {green:专家直接写}
- {green:专家和通用模型协作}
- {green:把评测方法、领域知识和搜索流程编码进专门的 kernel agent}
- {blue:基础模型变强以后，以前必须显式提供的能力可能变成模型自带的}
- {red:这些机制还剩多少额外价值，必须重新测量}：{gray:不能继承旧结论}

## 现有方法的局限

现有工作都是在通用 agent 上叠一层 kernel 专用机制，分三类。

- **执行反馈和搜索**：{gray:KernelBench 用执行和 profiling 反馈做迭代精修，METR 用并行树搜索，AI CUDA Engineer 用进化搜索，AVO 把 agent 放进进化搜索的变异步骤}
- **保证评测可靠**：{gray:AKO4X 加 sanitizer 和反作弊检查，KDA 让 Codex 做独立验收}
- **领域知识和诊断工具**：{gray:CudaForge 用一个 Judge agent 解读 NCU 指标，KDA 提供从生产代码 PR 里建的 KernelWiki 和 profiling skill}
- **共同模式是「agent 有个短板，就加一个机制」**：{gray:每个机制的效果都和当时的模型绑定}
- **没有统一的对照**：{gray:这些机制比只给目标多出了多少，没有同模型、同任务范围的比较}
- **评测协议本身不可靠**：{gray:KernelBench-Verified 报告过一个 GPT-5.5 生成的 ReLU kernel，对已知 shape 直接返回输入，看上去快了 374 倍}

## JustGoal

JustGoal 是「只给目标」的对照组：{red:保留通用 agent 底座和目标硬件，去掉所有 kernel 专用层}。

- prompt 里只有目标算子、几条约束和「至少比参考实现快 1.2 倍」
- 评测循环由模型自己搭
  - {gray:先测参考实现的 device time}
  - {gray:再写一个 fp32 慢实现当正确性基准}
  - {gray:自己写编译、正确性检查和计时代码}
- 生成和验收分开：{gray:验收由作者独立做，统一用 FlashInfer-Bench 计时，进入比较的实现都要过官方正确性标准}

## 实验评估

在 B200 上用一个通用大模型跑一组算子和 shape，对照是人工维护的开源库和公开的最快专用 agent kernel。

- **相对开源库**：{orange:10 个算子里的 8 个上更快}，{gray:几何平均加速比从 FA4 backward 的 1.14× 到 GDN forward 的 2.34×，FA4 forward 和 Kimi Delta Attention 落后}
- **相对公开的最快专用 agent kernel**：{gray:9 个有可比 kernel 的算子里 5 个更快，MoE FP8 持平}
- **同模型对照**：{red:单 shape 任务上专用 harness 没有整体收益}{gray:，1.18× 对 1.12×；把目标扩大到算子定义里的全部 workload，专用 harness 才显出优势，0.97× 对 0.71×}
- **模型自建的正确性检查仍然会漏**：{gray:检查由模型自己写，没有外部约束拦住不达标的版本，作者独立复测时仍有实现不过关}

## 启发

- **专门机制要在同模型、同任务范围下和「只给目标」的基线比，{orange:赢了才算数}**
- 专家分层、curator 去重、证据指针这些机制都叠在 LLM 之上，可以照这个做法做一次对照
- 同一批实验任务、同一个模型，一组走完整的专家链路，一组只给 worker 目标，看报告压缩和提名带来多少净收益
- 前提是实验任务没有 kernel 那样干净的计时标准，基线怎么定义要先想清楚
- 模型自建的验收会漏，节点结果的验收仍然由 Host 侧确定性执行
