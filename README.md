# How Minecraft Mobs Find You
This project is meant to demonstrate the pathfinding techniques used by mobs in the video game *Minecraft*.

## Overview
Mobs in *Minecraft* navigate the world using a variation of the A* pathfinding algorithm. Rather than simply searching for the shortest route, the algorithm evaluates possible routes by considering both the distance already traveled and the estimated distance remaining. It also accounts for terrain difficulty, assigning additional costs to certain types of terrain. This Explorable demonstrates what happens inside a zombie’s “brain” as it evaluates its surroundings and decides where to go next.

## Features
This Explorable includes a live demo that:
- Allows you to place and break blocks.
- Shows how zombies navigate different terrain types, including obstacles and terrain with additional movement costs.
- Allows you to view the detection radius of the zombie.
- Allows you to change the speed of the simulation.
- Allows you to pause the simulation and move through it one step at a time.

It then explains how the math behind the pathfinding works.

## Built With

- HTML5
- CSS3
- JavaScript
- HTML Canvas API
- Tailwind CSS
- Google Fonts

## Running Locally

1. Clone this repository.
2. Open `index.html` in a web browser.
3. Make sure you have an internet connection
   for the external fonts and Tailwind CSS CDN.

No build process or installation is required.

## Credits and Attributions

**Images**
- Minecraft Zombie Image: https://minecraftfaces.com/zombie-face/
- Minecraft Steve Image: https://minecraftfaces.com/steve-face/
- Minecraft Fire GIF: https://minecraft.wiki/images/Fire_wall.gif?474d7
- Minecraft Stone Block Image: https://www.planetminecraft.com/texture-pack/stonier-stone/

**Fonts**
- Pixelfy Sans: https://fonts.google.com/specimen/Pixelify+Sans
- Noto Serif: https://fonts.google.com/noto/specimen/Noto+Serif
- Roboto: https://fonts.google.com/specimen/Roboto

**Other**
- Tailwind CSS
- Lots and LOTS of WolframAlpha

**AI Usage**
Parts of simulator.js were made with assistance of AI. However, the total AI usage is less than 30%.
