# Component map

New parts are green, changed parts are yellow.

<!-- plantuml:begin -->
![PlantUML diagram](images/component-map.1.svg)

<details>
<summary>Diagram source</summary>

```plantuml
@startuml
left to right direction
package "packages/core" {
  [browser.ts] as core #FFF3B0
}
package "packages/vscode, extension host" {
  [extension.ts] as ext #FFF3B0
  [preview-manager.ts] as preview #FFF3B0
  [diagnostics.ts] as marks #C8E6C9
  [explorer panels] as panels #C8E6C9
  [render-service.ts] as service #FFF3B0
}
package "packages/vscode, worker thread" {
  [render-worker.ts] as worker #FFF3B0
  [check.ts] as check #C8E6C9
}
package "packages/vscode, webview" {
  [webview/main.ts] as page #C8E6C9
}
[plantuml-engine] as engine
[plantuml-grammar] as grammar
[dot-explorer] as explorer

ext --> preview
ext --> marks
ext --> panels
preview --> service
marks --> service
panels --> service
service --> worker
worker --> check
worker --> core
check --> grammar : first
check --> core : confirms
core --> engine : SVG and xdot
panels <--> page : messages
page --> explorer
@enduml
```

</details>

<!-- plantuml:end -->
