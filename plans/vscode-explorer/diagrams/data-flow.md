# Data flow

## A check after an edit

<!-- plantuml:begin -->
![PlantUML diagram](images/data-flow.1.svg)

<details>
<summary>Diagram source</summary>

```plantuml
@startuml
actor Author
participant "diagnostics.ts" as marks
participant "worker" as worker
participant "plantuml-grammar" as grammar
participant "core, engine" as engine
Author -> marks : edits the file
marks -> marks : ends the check that is running
marks -> marks : waits 200 ms
marks -> worker : check
loop each diagram
  worker -> grammar : accepts
  alt accepted, closed, no !include
    worker -> worker : no problem
  else
    worker -> engine : renderDiagramXdot
    engine --> worker : graph, unsupported or error with a line
  end
end
worker --> marks : problems
marks -> marks : drops them if the text changed
marks --> Author : marks
@enduml
```

</details>

<!-- plantuml:end -->

## Open in Explorer

<!-- plantuml:begin -->
![PlantUML diagram](images/data-flow.2.svg)

<details>
<summary>Diagram source</summary>

```plantuml
@startuml
actor Author
participant "panels" as panels
participant "page" as page
participant "dot-explorer" as explorer
participant "worker" as worker
Author -> panels : Open in Explorer
panels -> page : creates it
page -> panels : ready
panels -> page : open
page -> explorer : open(stub, layout)
explorer -> page : layout(signal)
page -> panels : lay-out 1
panels -> worker : xdot
alt done
  worker --> panels : graph
  panels --> page : laid-out 1
  page --> explorer : bytes
  explorer --> Author : the diagram
else Cancel
  Author -> explorer : Cancel
  explorer -> page : abort
  page -> panels : cancel-layout 1
  panels -> worker : ends the thread
end
@enduml
```

</details>

<!-- plantuml:end -->
