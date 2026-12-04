# Habitat Studio

Habitat Studio is a local 3D home designer for Windows. Build a floor plan on a flat plot, furnish it from the catalog, and edit each wall face, floor piece, or furnishing independently.

## Launch on Windows

1. Have Node.js 24 with npm and Microsoft Edge available.
2. Double-click [launch.cmd](launch.cmd) inside the project folder. The first launch installs the local dependencies. Each launch builds the app and opens the editor in its own Edge window.
3. Leave the launcher window open during editing. To stop the server, save your project and press `Ctrl+C` in the launcher window.

The editor and bundled catalog work offline once the dependencies are installed. If Edge does not open automatically, use the local address printed in the launcher window.

## Deploy on Render

1. In the [Render Dashboard](https://dashboard.render.com/), select **New → Web Service → Git Provider**. Connect GitHub and choose `MrUnknown2005/3D-project`.
2. Select branch `main`, runtime **Node**, and leave **Root Directory** blank. Set **Build Command** to `npm ci --include=dev && npm run build`, **Start Command** to `npm start`, and **Health Check Path** to `/healthz`.
3. Choose **Free** for a trial. Add `HABITAT_ACCESS_PASSWORD` under **Environment Variables** with a unique password of at least 16 characters. Render supplies the port and public URL. The repository pins the Node version in `.node-version`.
4. Select **Deploy Web Service**. When the service is live, open its `.onrender.com` URL in a browser. Sign in with username `habitat` and the password from step 3. To check the editor, create a project, save it, and reload the page.

For persistent saves on a paid instance, attach a persistent disk at `/var/data` and set the environment variable `HABITAT_DATA_DIR` to `/var/data`. This keeps projects, uploaded assets, exported ZIPs, and workspace settings on that disk. On Free, use **Project menu → Export project** to download a backup ZIP. Free service files are cleared on restart, redeploy, or spin-down. To move a local design to the hosted editor, export it from the Windows app and import its ZIP in Render.

[Render web services](https://render.com/docs/web-services) · [Free instances](https://render.com/docs/free) · [Persistent disks](https://render.com/docs/disks)

## Design a home

- Use the Build tools to draw walls and room boundaries, add doors and windows, and lay flooring. Automatic tiling creates individually selectable pieces with shared edges. Existing narrow tile seams and overlapping story joints close in the viewport. Select a wall to edit each face separately.
- Open **Build → Tiles & Flooring → Floor Shapes** to place a precise shape on the active floor. Change its dimensions in Size or choose **Edit outline** to move corners. **Fit to outline** previews an existing room or lower-floor outline before applying it.
- Open Garden to draw lawns, planting beds, and patios. Click corners on the plot, then press Enter to finish. **Cross Section** offers separate short- and long-grass presets. Choose one to draw a lawn or apply it to the selected lawn. All garden items belong on the ground plot or on a walkable balcony deck. If an item is too large, use **Resize before placing**.
- Filter furniture by category and theme. Drag a divider to resize Library or Inspector, or focus a divider and press the arrow keys. The top bar can hide or show either panel. On narrower windows, the same controls open drawers.
- Drag catalog items into the scene or choose a design and click to place it. Numeric fields include drag bars. Drag right or up to increase a value, hold Shift for finer movement, or type an exact value. Use arrow keys on a focused bar and Escape to cancel a drag.
- Open Build to browse doors, windows, flooring, walls, balconies, window covers, stairs, columns, and roof sections. Choose a preset and follow the placement prompt. Use the Inspector to edit door leaf and frame colors. A pet flap can mount through a wall or through a compatible door’s solid lower panel.
- Mount a complete balcony on a wall face and set its height with Mount elevation. Modular rails, screens, corners, and supports snap near deck edges when surface snapping is enabled.
- Attach a cover to an installed window and drag **Closure** to any position from open to closed. The window library also lets you edit the window itself and save a customized preset with the project.
- Open a built-in reference design from the project menu, including the three-story townhouse and two four-story buildings. Each reference opens as a fresh editable project. Starter opens an empty plot with Layers selected.
- In Layers, select a floor to work on it alone, or use the plus button next to another floor to edit both. Plan shows the active floor, and the viewport switch swaps between the two. Whole building shows a read-only overview. Use Floor settings to rename or duplicate a floor, and the Inspector’s Move or copy to floor action to transfer items.
- Choose **Weather** in the viewport toolbar to set intensity or pause animated effects. Plan view stays still while you edit.
- Use Day/Night and Shadows in the viewport toolbar. Settings also has a **Night** switch for the current project and a **Dark** switch for the editor and furniture previews. Appearance and placement preferences are remembered across launches. Select a light fixture to switch it independently and set its brightness and color. Select a plant or furnishing to change how it casts and receives shadows.
- Open **Anderson** for automatic Live checks or a manual Test. Reset restores the design after a collapse. The sandbox estimates bearing, span, and weather loads for visual feedback. Place an actual slab when supporting a building above decorative tiles.
- In **Weather**, choose from 17 presets, including extreme weather, set the wind direction, or use the time-of-day controls. The compass aligns the viewport to North, East, South, or West.
- In **Roofs & Canopies**, select a roof profile, then adjust pitch, overhang, and finish in the Inspector. Place chimneys by clicking a roof. Cooking appliances have heat and lid or door controls, and can route smoke through a selected chimney.
- Open **Project Check** to locate unsupported items, missing assets, and save or rendering failures. When an older project contains unsupported upper-floor garden items, the editor moves them to Ground floor as one undoable change and lists what moved. Open **Help and shortcuts → Start Here** for a walkthrough in a new practice project.
- Use the toolbar to switch views. Scroll or use the Zoom bar to zoom, and right-drag to pan. Expand Camera for precise pan and look controls. In Plan, choose Resize selection to stretch wall ends or drag the corners of a room or garden patch.
- Focus the viewport and hold WASD to move the camera in any view. Q raises the camera and E lowers it. Arrow keys also move in Walk. Press V to select, Shift+W to draw a wall, R to rotate, F to focus, and Escape to cancel. Ctrl+S saves, Ctrl+Z undoes, Ctrl+Shift+Z redoes, Ctrl+D duplicates, Ctrl+C and Ctrl+V copy and paste, and Delete removes the selection.
- Import a `.glb` file or a `.gltf` model together with its companion files. The editor copies the selected files into its local catalog.
- Use the project controls to start, open, duplicate, or save a design. Export a project package to transfer a design together with its referenced custom assets.

## Local storage

| Contents | Path inside this folder |
| --- | --- |
| Saved project documents | `projects/` |
| Imported models and textures | `imports/` |
| Exported ZIP packages | `exports/` |
| Dedicated Edge profile and cache | `.local/edge-profile/` and `.local/edge-cache/` |
| Local dependencies and built editor | `node_modules/` and `dist/` |

Keep `projects/` and `imports/` together when moving the working library, or use the project export for one design.

## Roadmap

The next planned upgrades are named camera views and dimensioned floor-plan exports.

## Development checks

From this folder, run `npm run build` for type checking and the production build, `npm test` for model and storage tests, or `npm run test:browser` for end-to-end checks in Edge after building.

