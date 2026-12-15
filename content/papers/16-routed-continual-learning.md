---
title: Routed Continual Learning：让路由决定经验怎么存、和谁共享
en: Routed Continual Learning
order: 16
venue: arXiv 2026
link: https://arxiv.org/abs/2610.38796
linkLabel: arXiv 2610.38796
summary: 把持续学习当成路由问题，每个任务到来前由 LLM 路由器同时选一个记忆系统和一簇状态，比单一全局历史高出最大可达 reward 的 15–30%，成本低 65–72%。
tags: 持续学习, 记忆系统, 论文
---

## 背景

大规模部署的 Agent 会反复遇到相关的问题，彼此的经验本来可以复用。

- **场景来自 CL-Bench**：{gray:一个 instance 是一个问题，同一领域的一串 instance 叫一个 task，比如 text-to-SQL 转换或跟固定对手打扑克}
- **真实环境里 task 交错到来**：{gray:Agent 只拿到当前 prompt 和响应格式，没有任务标签}
- **复用的收益**：{gray:省 token、少走弯路、不重复同一个错误}

## 问题

没有一个保留经验的办法在所有场景下都好用。

- **{green:一份全局历史}**：{gray:保留了所有细节，但越来越贵，还把不该放在一起的经验混在一起}
- **{blue:压成一种固定的表示}**：{gray:成本降下来了，别的任务需要的细节又丢了}
- {red:任务一旦交错，Global ICL 相对无状态只多出 0.015 的增益}
  - {gray:CL-Bench 里每个 task 单独评测时，最朴素的 ICL（把历史放进上下文）比专门的记忆系统还强}

## 现有方法的局限

三类做法都默认了一种表示、一份全局状态。

- **改 prompt 或增补上下文**：{gray:APE 和 GEPA 离线迭代提示词，Dynamic Cheatsheet 和 ACE 维护一份跨问题不断增长的策略笔记}
- **记忆系统**：{gray:MemGPT 保留原始上下文，Mem0 抽取事实，Reflexion 和 ReasoningBank 保留反思和推理策略，Voyager 保留技能}
- **harness hook**：{gray:在消息进入 Agent 自身逻辑之前拦截并改写，AutoGen 和生产环境的 guardrail 中间件都属于这种}
- **不同任务要的表示不一样**：{gray:编码任务想要 repo 索引，工具型任务想要样例，数据分析想要时间序列模型}
- **事先不知道哪段经验对未来哪个问题有用**：{gray:复用太宽会把无关状态混进来，该新建时不新建又断了迁移}
- {gray:就算只做分簇，对 ICL 有效，对本来就按相似度检索的 ReasoningBank 未必有效}

## Routed Continual Learning

把持续学习当成一个路由问题：{red:每个 instance 到来之前，LLM router 同时决定复用哪个 cluster、用哪个记忆系统}。

- **router 只做一次结构化输出调用**：决定{green:复用已有的 cluster}还是{blue:新建一个}，{gray:新建时从固定的五个记忆系统里选一个}
- **cluster 是某个记忆系统的隔离实例**：{gray:有自己的状态和一段不可变的描述，说明哪些 instance 应该共享它}
- **router 的输入有限**：{gray:只看当前 prompt、各记忆系统的声明和每个 cluster 的摘要，看不到原始轨迹和内部状态，也没有任务标签和 reward}
- **Context Memory Adapter**：{gray:在 Agent 第一轮之前把选中 cluster 的状态注入上下文，结束后只用这条轨迹更新它，不改 Agent 的工具和输出格式}
- **五个记忆系统**：{gray:一个保留原始轨迹，一个蒸馏推理策略，三个维护数值状态}

## 实验评估

实验把 CL-Bench 的任务和 τ3-Bench 银行客服的 instance 交错成一条流，在多个前沿模型上重复跑，对照是只维护一份全局历史的 Global ICL。

- **normalized reward 比 Global ICL 高出最大可达 reward 的 15–30%**：{gray:估算 API 成本低 65–72%}
- **{red:分簇这一步最有用}**：{gray:选记忆系统本身只多出 0.002 到 0.076}
- **带任务标签的 ground-truth 分配只比 router 略高**：{gray:Opus 5 上只高 0.008，Gemini 3.7 Flash 上高 0.071}
- **router 自己的选择相当稳定**：{gray:86% 的情况下选了同一个记忆系统，91% 的情况下划出同一个分簇}
- {gray:只做了顺序处理，没有验证并发更新}

## 启发

- **经验不该只有一份，{orange:谁和谁共享状态应该由路由决定}**
- 专家上下文有 12 KB 预算，可以按实验方向或数据集把历史分区，每个分区只留一段不可变描述加轨迹计数
- 激活专家时先路由再取上下文，而不是把所有历史压进一份报告
- router 是 LLM 判断，派发默认走确定性策略，引入时让它只出提案、由 Host 校验
- 风险：论文只做了顺序处理，并发更新没有验证
