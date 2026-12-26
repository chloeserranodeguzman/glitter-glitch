# The journey through Glitter Glitch

One drawing, from the first step to the last. It was drawn from the code on December 26, 2026. When a step is added, taken out or proven, change it here too.

## From a sound to a glittering wall

- **Green:** tests cover it. YouTube and the microphone are stand-ins in those tests
- **Yellow:** it needs a real microphone, a real YouTube clip or a real camera
- **Blue, dashed:** planned

```mermaid
flowchart TD
  OPEN["1. Open the page<br>and pick a sound"]:::tests --> BEAT["Play the beat<br>Made live in the browser"]:::tests
  OPEN --> SONG["Your song<br>A file from your device"]:::tests
  OPEN --> MIC["Microphone<br>It listens to the room"]:::person
  SONG <--> BAD["The song won’t play, or<br>no microphone. It says<br>so, and what to try"]:::tests
  MIC <--> BAD
  SITE["Inside another website<br>It follows that site’s music"]:::tests --> SEE
  BEAT --> SEE["2. The wall follows it<br>Glitter flies on every kick"]:::tests
  SONG --> SEE
  MIC --> SEE
  SEE <--> PAINT["Drag to spray,<br>or type your own Tag"]:::tests
  SEE <--> SWITCH["Glitch and Glitter,<br>on or off"]:::tests
  SEE <--> VIDEO["Video and Next clip<br>A real YouTube clip"]:::person
  SEE <--> SLOW["Slow device: fewer pixels<br>Less motion: still until<br>you press something"]:::tests
  SEE --> FILM["On camera,<br>behind a DJ set"]:::person
  SEE -.-> REC["Planned: a Record button<br>Today it is a hidden test"]:::next
  classDef tests fill:#d5ecd9,stroke:#2f7d46,color:#143d20
  classDef person fill:#fde9b8,stroke:#a87400,color:#4a3300
  classDef next fill:#e3e6f5,stroke:#5560a8,color:#22285c,stroke-dasharray:5 4
```

- **Turns yellow green:** trying it with a real microphone and a real clip, and on camera behind a DJ set
- **Planned:** a Record button for everyone, if it works with a real song, in Safari, on a phone and in a video editor. Until then, only `?record` at the end of the address shows it
