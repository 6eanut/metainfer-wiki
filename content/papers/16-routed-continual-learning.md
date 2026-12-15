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

大规模部署的 Agent 会反复遇到相关的问题，彼此的经验本来可以复用：省 token、少走弯路、不重复同一个错误。论文用的场景来自 CL-Bench：一个 instance 是一个问题，同一领域的一串 instance 叫一个 task，比如 text-to-SQL 转换或跟固定对手打扑克。真实环境里这些 task 交错到来，Agent 只拿到当前 prompt 和响应格式，没有任务标签。

## 问题

没有一个保留经验的办法在所有场景下都好用。一份全局历史保留了所有细节，但越来越贵，还把不该放在一起的经验混在一起；压成一种固定的表示，成本降下来了，别的任务需要的细节又丢了。CL-Bench 自己的结论就是例子：每个 task 单独评测时，最朴素的 ICL（把历史放进上下文）比专门的记忆系统还强；可任务一旦交错，Global ICL 相对无状态只多出 0.015 的增益。

## 现有方法怎么解决

现有工作大致分三类。一类改 prompt 或增补上下文：APE 和 GEPA 离线迭代提示词，Dynamic Cheatsheet 和 ACE 维护一份跨问题不断增长的策略笔记。一类是记忆系统，区别主要在保留什么：MemGPT 保留原始上下文，Mem0 抽取事实，Reflexion 和 ReasoningBank 保留反思和推理策略，Voyager 保留技能。还有一类是 harness hook，在消息进入 Agent 自身逻辑之前拦截并改写，AutoGen 和生产环境的 guardrail 中间件都属于这种。

## 现有方法的不足

这三类做法都默认了一种表示、一份全局状态。编码任务想要 repo 索引，工具型任务想要样例，数据分析想要时间序列模型，它们要的本来就不一样。更麻烦的是事先不知道哪段经验对未来哪个问题有用：复用太宽会把无关状态混进来，该新建时不新建又断了迁移。论文还指出，就算只做分簇，对 ICL 有效，对本来就按相似度检索的 ReasoningBank 未必有效。

## 论文的方法

Routed Continual Learning 把持续学习当成一个路由问题：每个 instance 到来之前，一个 LLM router 做一次结构化输出调用，决定复用已有的 cluster 还是新建一个，新建时从固定的五个记忆系统里选一个。cluster 是某个记忆系统的隔离实例，有自己的状态和一段不可变的描述，说明哪些 instance 应该共享它。router 只看当前 prompt、各记忆系统的声明和每个 cluster 的摘要，看不到原始轨迹和内部状态，也没有任务标签和 reward。Context Memory Adapter 在 Agent 第一轮之前把选中 cluster 的状态注入上下文，结束后只用这条轨迹更新它，不改 Agent 的工具和输出格式。五个系统里，一个保留原始轨迹，一个蒸馏推理策略，三个维护数值状态。

## 实验与结果

实验把 CL-Bench 的任务和 τ3-Bench 银行客服的 instance 交错成一条流，在多个前沿模型上重复跑，对照是 Global ICL 这类只维护一份全局历史的做法。Routed CL 的 normalized reward 比 Global ICL 高出最大可达 reward 的 15–30%，估算 API 成本也低得多。拆开看，分簇这一步最有用，选记忆系统本身的增量很小；换成带任务标签的 ground-truth 分配也只比 router 略高，router 自己的选择则相当稳定，多数情况下选了同一个记忆系统、划出同一个分簇。

## 对 MetaInfer 的启发

这篇最值得借鉴的是：经验不该只有一份，谁和谁共享状态应该由路由决定。MetaInfer 的专家上下文有 12 KB 预算，L0 branch 把子树压成 BranchReport，可以照这个思路按实验方向或数据集把历史分区，每个分区只留一段不可变描述加轨迹计数，激活专家时先路由再取上下文。风险在于 router 是 LLM 判断，而 MetaInfer 的派发默认走确定性策略，引入时得让它只出提案、由 Host 校验；论文也只做了顺序处理，没有验证并发更新。
