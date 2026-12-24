# so-sys

紙のゲームブックを「本という物」として再現するゲームブックRPGエンジンと、その上で読める本（コンテンツ）。ブラウザの Canvas 2D と Vanilla JS（ES Modules、ビルドなし）で動く。コードを変更する者は必ず `./PROJECT_CONSTITUTION.md` に従うこと。

開発は DIR/REQ/RES 駆動で行う（DIR: `_log/dir/`、REQ: `_log/req/`、RES: `_log/res/`）。

* **プロジェクト立ち上げ前**（`PROJECT_ARCHITECTURE.md` がまだ雛形のまま）なら、`_doc/INITIAL_PROJECT_STARTUP.md` の手順に従う。
* **リード設計セッション**（ゲームのルールや次の Phase の目的を相談し、DIR を策定する）では、スキル `oz-dir-session` の手順に従う。
* **進行役セッション**（DIR を渡されて Phase の間ずっと生きる親。REQ作成などの現場設計セッションと、サブフェイズごとの実装セッションを子として起動する）では、スキル `oz-phase-session` の手順に従う。
* **現場設計セッション**（進行役から起動された子。REQ作成・REQ見直し・調査・Phase クローズのどれか1つを行う。単発の Interrupt / Survey の REQ もここで作る）では、スキル `oz-req-session` の手順に従う。
* **実装セッション**（進行役または現場設計セッションから1つの REQ を渡されて起動された子）では、スキル `oz-impl-session` の手順に従う（実装はサブエージェント `oz-implementer`、監査は `oz-auditor` に任せる）。
* **サブエージェントとして起動された場合**は、渡された指示とエージェント定義だけに従い、上記スキル・手順書は参照しない。
