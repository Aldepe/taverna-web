# 0017. One scene for two kinds of map

- Status: accepted
- Date: 2026-12-31

## Context

The map of the world could be one more page of the campaign, fill the whole window, or be a model with its places cut out of paper. The second one was chosen, with a button to go to the third one.

The first drawings of it were an image with buttons on top. The table already had a scene with a camera, a parchment, a wooden table and the fog.

## Options

| | For | Against |
|---|---|---|
| An image and buttons for the page, and Three.js for the model | The page would not need a graphics card | Two programs that do the same, and the fog twice |
| **The same scene seen from above or from a side** | The camera tilts, the places stand up, and it is only one thing | It needs WebGL also for the page |

## Decision

- What both maps need is in `shared/scene`: the camera, the parchment, the light, the room and the fog. The table keeps its tokens, and the world its places.
- From above, the places are painted on the map. When the camera tilts they stand up one after the other, and then one sees the paper that was left around each drawing. They are only one mesh, so four hundred of them cost the same as one.
- When somebody comes near, the places and the roads grow less than the map. The names of the regions are painted on the land, and grow more.
- The names are HTML over the picture, so that they can be read by anything that reads a page, and reached with the keyboard. When two of them do not fit, the one of the bigger place stays.
- There is also a list with every place, for whoever knows the name and not where it is, and for the browsers that cannot draw.
- The fifteen drawings are ours. The one that a new place gets depends on its name: «La Torre del Vigía» begins as a tower.
- A road is drawn with the finger from a place to another one, and is saved with as few bends as it needs.

## Why

A change in how the fog looks should not have to be done twice.

## What it costs

- The page of the map needs Three.js. It is the same file as for the table, so most people already have it.
