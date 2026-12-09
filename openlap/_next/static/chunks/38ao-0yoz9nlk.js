(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,16332,e=>{"use strict";var t=e.i(95372),i=e.i(90072),n=e.i(43662);class s{constructor(e,t){this.uid=e,this.cid=e.match(/^(.*):f(\d+)$/)[1],this.name=t,this.timestamp=0,this.cpu=0,this.gpu=0,this.fps=0,this.children=[],this.parent=null}}class r extends s{constructor(e,t,i,n){let s=t.name;""===s&&(t.isScene?s="Scene":t.isQuadMesh&&(s="QuadMesh")),super(e,s),this.scene=t,this.camera=i,this.renderTarget=n,this.isRenderStats=!0}}class a extends s{constructor(e,t){super(e,t.name||(t.isComputeNode?"Compute":"Compute Group")),this.computeNode=t,this.isComputeStats=!0}}function o(e){return e.renders.length>0||e.computes.length>0}class l extends t.InspectorBase{constructor(){super(),this.currentFrame=null,this.currentContext=null,this.currentRender=null,this.currentCompute=null,this.currentNodes=null,this.lastFrame=null,this.frames=[],this.framesLib={},this.maxFrames=512,this._lastFinishTime=0,this._lastRenderedFinishTime=0,this._resolveTimestampPromise=null,this._rAFId=null,this.overdraw=!1,this._overdrawMaterial=null,this._renderingOverdraw=!1,this.isRendererInspector=!0}getParent(){return this.currentContext||this.getFrame()}begin(){super.begin(),this.currentFrame=this._createFrame(),this.currentContext=this.currentFrame,this.currentRender=null,this.currentCompute=null,this.currentNodes=[]}finish(){super.finish();let e=performance.now(),t=this.currentFrame;t.finishTime=e,o(t)?(t.deltaTime=e-(this._lastRenderedFinishTime>0?this._lastRenderedFinishTime:e),this._lastRenderedFinishTime=e):t.deltaTime=e-(this._lastFinishTime>0?this._lastFinishTime:e),this.addFrame(t),this.fps=this._getFPS(),this.lastFrame=t,this.currentFrame=null,this.currentContext=null,this.currentRender=null,this.currentCompute=null,this.currentNodes=null,this._lastFinishTime=e}_renderOverdraw(){let e=this.getPrimaryPass();if(null===e)return;let s=this.getRenderer();null===this._overdrawMaterial&&(this._overdrawMaterial=new n.LM({colorNode:(0,t.vec3)(.25),blending:i.tq,depthTest:!0,depthWrite:!0}));let{scene:r,camera:a}=e,o=t.RendererUtils.resetRendererAndSceneState(s,r);s.toneMapping=i.rK,s.outputColorSpace=i.Rg,r.overrideMaterial=this._overdrawMaterial,this._renderingOverdraw=!0,s.render(r,a),this._renderingOverdraw=!1,t.RendererUtils.restoreRendererAndSceneState(s,r,o)}_getFPS(){let e=0,t=0;for(let i=this.frames.length-1;i>=0;i--){let n=this.frames[i];if(!1!==o(n)&&(e++,(t+=n.deltaTime)>=1e3))break}return t>0?1e3*e/t:0}_createFrame(){return{frameId:this.nodeFrame.frameId,resolvedCompute:!1,resolvedRender:!1,deltaTime:0,startTime:performance.now(),finishTime:0,miscellaneous:0,children:[],renders:[],computes:[]}}getPrimaryPass(){let e=this.getFrame(),t=null;for(let i of e.renders)if(!0===i.scene.isScene){t=i;break}return t}getFrame(){return this.currentFrame||this.lastFrame}getFrameById(e){return this.framesLib[e]||null}updateTabs(){}resolveFrame(){}async resolveTimestamp(){return null!==this._resolveTimestampPromise||(this._resolveTimestampPromise=new Promise(e=>{this._rAFId=requestAnimationFrame(async()=>{this._rAFId=null;let t=this.getRenderer();if(null===t){this._resolveTimestampPromise=null,e();return}if(t.backend.hasTimestamp){if(await t.resolveTimestampsAsync(i.RG.COMPUTE),await t.resolveTimestampsAsync(i.RG.RENDER),t!==this.getRenderer()){this._resolveTimestampPromise=null,e();return}let n=t.backend.getTimestampFrames(i.RG.COMPUTE),s=t.backend.getTimestampFrames(i.RG.RENDER);for(let e of[...new Set([...n,...s])]){let i=this.getFrameById(e);if(null!==i){if(!1===i.resolvedCompute)if(i.computes.length>0){if(n.includes(e)){for(let e of i.computes)t.backend.hasTimestampQuery(e.uid)?e.gpu=t.backend.getTimestamp(e.uid):(e.gpu=0,e.gpuNotAvailable=!0);i.resolvedCompute=!0}}else i.resolvedCompute=!0;if(!1===i.resolvedRender)if(i.renders.length>0){if(s.includes(e)){for(let e of i.renders)t.backend.hasTimestampQuery(e.uid)?e.gpu=t.backend.getTimestamp(e.uid):(e.gpu=0,e.gpuNotAvailable=!0);i.resolvedRender=!0}}else i.resolvedRender=!0;!0===i.resolvedCompute&&!0===i.resolvedRender&&this.resolveFrame(i)}}}else for(let e of this.frames)if((!0!==e.resolvedCompute||!0!==e.resolvedRender)&&null!==this.getFrameById(e.frameId-1)){if(!1===e.resolvedCompute){for(let t of e.computes)t.gpu=0,t.gpuNotAvailable=!0;e.resolvedCompute=!0}if(!1===e.resolvedRender){for(let t of e.renders)t.gpu=0,t.gpuNotAvailable=!0;e.resolvedRender=!0}!0===e.resolvedCompute&&!0===e.resolvedRender&&this.resolveFrame(e)}this._resolveTimestampPromise=null,e()})})),this._resolveTimestampPromise}get isAvailable(){return null!==this.getRenderer()}addFrame(e){if(this.frames.length>=this.maxFrames){let e=this.frames.shift();delete this.framesLib[e.frameId]}this.frames.push(e),this.framesLib[e.frameId]=e,this.isAvailable&&(this.updateTabs(),this.resolveTimestamp())}inspect(e){if(!1===this.enabled)return;let t=this.currentNodes;null!==t?t.push(e):(0,i.DM)('RendererInspector: Unable to inspect node outside of frame scope. Use "renderer.setAnimationLoop()".')}beginCompute(e,t){let i=this.getFrame();if(!i)return;let n=new a(e,t);n.timestamp=performance.now(),n.parent=this.getParent(),i.computes.push(n),n.parent.children.push(n),this.currentCompute=n,this.currentContext=n}finishCompute(){if(!this.getFrame())return;let e=this.currentCompute;e.cpu=performance.now()-e.timestamp,this.currentContext=e.parent,this.currentCompute=e.parent&&e.parent.isComputeStats?e.parent:null}beginRender(e,t,i,n){let s=this.getFrame();if(!s)return;let a=new r(e,t,i,n);a.timestamp=performance.now(),a.parent=this.getParent(),s.renders.push(a),a.parent.children.push(a),this.currentRender=a,this.currentContext=a}finishRender(){let e=this.getFrame();if(!e)return;let t=this.currentRender;t.cpu=performance.now()-t.timestamp,this.currentContext=t.parent,this.currentRender=t.parent&&t.parent.isRenderStats?t.parent:null,!0===this.overdraw&&!1===this._renderingOverdraw&&t.parent===e&&null===this.getRenderer().getRenderTarget()&&this._renderOverdraw()}dispose(){null!==this._rAFId&&(cancelAnimationFrame(this._rAFId),this._rAFId=null),this._resolveTimestampPromise=null,null!==this._overdrawMaterial&&(this._overdrawMaterial.dispose(),this._overdrawMaterial=null),super.dispose()}}var d=i;class h{static init(e,t=null){let i=`
@scope (.three-inspector) {

	:scope {
		--profiler-background: #1e1e24f5;
		--profiler-header-background: #2a2a33aa;
		--profiler-header: #2a2a33;
		--profiler-border: #4a4a5a;
		--text-primary: #e0e0e0;
		--text-secondary: #9a9aab;
		--color-accent: #00aaff;
		--color-green: #4caf50;
		--color-yellow: #ffc107;
		--color-red: #f44336;
		--color-fps: rgb(63, 81, 181);
		--color-call: rgba(255, 185, 34, 1);
		--font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
		--font-mono: 'Courier New', Courier, monospace;

		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 1000;
		overflow: hidden;
		color-scheme: dark;
	}

	:scope * {
		pointer-events: auto;
	}

	.profiler-panel, .profiler-toggle, .detached-tab-panel,
	.profiler-panel *, .profiler-toggle *, .detached-tab-panel * {
		text-transform: initial;
		line-height: normal;
		box-sizing: border-box;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
		-webkit-tap-highlight-color: transparent;
	}

	.profiler-toggle {
		position: absolute;
		top: 15px;
		right: 15px;
		background-color: rgba(30, 30, 36, 0.85);
		border: 1px solid #4a4a5a54;
		border-radius: 12px 6px 6px 12px;
		color: var(--text-primary);
		cursor: pointer;
		z-index: 1002;
		transition: all 0.2s ease-in-out;
		/*font-size: 14px;*/
		font-size: 15px;
		backdrop-filter: blur(8px);
		box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
		display: flex;
		align-items: stretch;
		padding: 0;
		overflow: hidden;
		font-family: var(--font-family);
	}

	.profiler-toggle-graph {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: 100%;
		z-index: 0;
		pointer-events: none;
		background: transparent;
		border: none;
		border-radius: inherit;
		opacity: 0.5;
	}

	.profiler-toggle.toggle-left {
		right: auto;
		left: 15px;
		border-radius: 6px 12px 12px 6px;
		flex-direction: row-reverse;
	}

	.profiler-toggle.toggle-left .builtin-tabs-container {
		border-right: none;
		border-left: 1px solid #262636;
	}

	.profiler-toggle:hover {
		border-color: var(--color-accent);
	}

	.profiler-toggle.panel-open .toggle-icon {
		background-color: rgba(0, 170, 255, 0.2);
		color: var(--color-accent);
	}

	.toggle-icon {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		font-size: 20px;
		transition: background-color 0.2s;
	}

	.console-badge-container {
		position: absolute;
		top: 2px;
		right: 2px;
		display: flex;
		gap: 2px;
		pointer-events: none;
	}

	.console-badge,
	.tab-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 14px;
		height: 14px;
		padding: 0 4px;
		border-radius: 7px;
		font-size: 9px;
		font-weight: bold;
		color: #ffffff;
		line-height: 1;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
		border: 1px solid rgba(0, 0, 0, 0.2);
	}

	.tab-badge-container {
		position: absolute;
		top: 1px;
		right: 3px;
		display: flex;
		gap: 2px;
		pointer-events: none;
	}

	.console-badge.error,
	.tab-badge.error {
		background-color: var(--color-red);
	}

	.console-badge.warn,
	.tab-badge.warn {
		background-color: var(--color-yellow);
		color: #111111;
	}

	.profiler-toggle:hover .toggle-icon {
		background-color: rgba(255, 255, 255, 0.05);
	}

	.profiler-toggle.panel-open:hover .toggle-icon {
		background-color: rgba(0, 170, 255, 0.3);
	}

	.toggle-separator {
		width: 1px;
		background-color: var(--profiler-border);
	}

	.toggle-text {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: baseline;
		padding: 8px 14px;
		min-width: 80px;
		justify-content: right;
	}

	.toggle-text .fps-label {
		font-size: 0.7em;
		margin-left: 10px;
		color: #999;
	}

	.builtin-tabs-container {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: stretch;
		gap: 0;
		border-right: 1px solid #262636;
		order: -1;
	}

	.builtin-tab-btn {
		background: transparent;
		border: none;
		color: var(--text-secondary);
		cursor: pointer;
		padding: 8px 14px;
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		transition: all 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 32px;
		position: relative;
	}

	.builtin-tab-btn svg {
		width: 20px;
		height: 20px;
		stroke: currentColor;
	}

	.builtin-tab-btn:hover {
		background-color: rgba(255, 255, 255, 0.08);
		color: var(--color-accent);
	}

	.builtin-tab-btn:active {
		background-color: rgba(255, 255, 255, 0.12);
	}

	.builtin-tab-btn.active {
		background-color: rgba(0, 170, 255, 0.2);
		color: var(--color-accent);
	}

	.builtin-tab-btn.active:hover {
		background-color: rgba(0, 170, 255, 0.3);
	}

	.profiler-mini-panel {
		position: absolute;
		top: 60px;
		right: 15px;
		background-color: rgba(30, 30, 36, 0.85);
		border: 1px solid #4a4a5a54;
		border-radius: 8px;
		color: var(--text-primary);
		z-index: 9999;
		backdrop-filter: blur(8px);
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5);
		font-family: var(--font-family);
		font-size: 11px;
		width: 350px;
		max-width: calc(100vw - 30px);
		min-width: 170px;
		max-height: calc(100vh - 100px);
		overflow-y: auto;
		overflow-x: hidden;
		display: none;
		opacity: 0;
		transform: translateY(-10px) scale(0.98);
		transition: opacity 0.25s cubic-bezier(0.4, 0, 0.2, 1), 
					transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
	}

	.profiler-mini-panel.toggle-left {
		right: auto;
		left: 15px;
	}

	.profiler-mini-panel.visible {
		display: block;
		opacity: 1;
		transform: translateY(0) scale(1);
	}

	.profiler-toggle.toggle-bottom {
		top: auto;
		bottom: 15px;
	}

	.profiler-mini-panel.toggle-bottom {
		top: auto;
		bottom: 60px;
	}

	.profiler-mini-panel::-webkit-scrollbar {
		width: 6px;
	}

	.profiler-mini-panel::-webkit-scrollbar-track {
		background: transparent;
	}

	.profiler-mini-panel::-webkit-scrollbar-thumb {
		background: rgba(255, 255, 255, 0.15);
		border-radius: 3px;
		transition: background 0.2s;
	}

	.profiler-mini-panel::-webkit-scrollbar-thumb:hover {
		background: rgba(255, 255, 255, 0.25);
	}

	.mini-panel-content {
		padding: 0;
		font-size: 11px;
		line-height: 1.5;
		font-family: var(--font-mono);
		letter-spacing: 0.3px;
		user-select: none;
		-webkit-user-select: none;
	}

	.mini-panel-content .profiler-content {
		display: block !important;
		background: transparent;
	}

	.mini-panel-content .list-scroll-wrapper {
		max-height: calc(100vh - 120px);
		overflow-y: auto;
		overflow-x: hidden;
		width: 100%;
	}

	.mini-panel-content .list-scroll-wrapper::-webkit-scrollbar {
		width: 4px;
	}

	.mini-panel-content .list-scroll-wrapper::-webkit-scrollbar-track {
		background: transparent;
	}

	.mini-panel-content .list-scroll-wrapper::-webkit-scrollbar-thumb {
		background: rgba(255, 255, 255, 0.1);
		border-radius: 2px;
	}

	.mini-panel-content .list-scroll-wrapper::-webkit-scrollbar-thumb:hover {
		background: rgba(255, 255, 255, 0.2);
	}

	.mini-panel-content .parameters {
		background: transparent;
		border: none;
		box-shadow: none;
		padding: 4px;
	}

	@media screen and (max-width: 340px) {

		.mini-panel-content .parameters {
			min-width: 0 !important;
		}

	}

	.mini-panel-content .list-container.parameters {
		padding: 2px 6px 0px 6px !important;
	}

	.mini-panel-content .list-header {
		display: none;
		padding: 2px 4px;
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.mini-panel-content .list-item {
		border-bottom: 1px solid rgba(74, 74, 90, 0.2);
		transition: background-color 0.15s;
	}

	.mini-panel-content .list-item:last-child {
		border-bottom: none;
	}

	.mini-panel-content .list-item:hover {
		background-color: rgba(255, 255, 255, 0.04);
	}

	.mini-panel-content .list-item.actionable:hover {
		background-color: rgba(255, 255, 255, 0.06);
		cursor: pointer;
	}

	.info-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background-color: rgba(255, 255, 255, 0.1);
		color: var(--text-secondary);
		font-size: 10px;
		font-style: italic;
		margin-left: 6px;
		cursor: help;
		position: relative;
		vertical-align: middle;
		top: -1px;
	}

	.info-icon.active {
		background-color: var(--color-accent);
		color: white;
	}

	@media (hover: hover) {
		.info-icon:hover {
			background-color: var(--color-accent);
			color: white;
		}
	}

	.info-tooltip {
		position: fixed;
		transform: translate(-50%, -100%);
		background-color: rgba(30, 30, 36, 0.95);
		border: 1px solid var(--profiler-border);
		border-radius: 6px;
		padding: 10px 14px;
		color: var(--text-primary);
		font-size: 12px;
		width: max-content;
		max-width: 250px;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
		opacity: 0;
		visibility: hidden;
		transition: opacity 0.2s, visibility 0.2s;
		z-index: 999999;
		font-style: normal;
		font-family: var(--font-family);
		text-align: left;
		white-space: normal;
	}

	.info-tooltip h3 {
		margin: 0 0 6px 0;
		font-size: 13px;
		color: var(--color-accent);
	}

	.info-tooltip strong {
		font-weight: 600;
		color: white;
	}

	/* Style adjustments for lil-gui look */
	.mini-panel-content .item-row {
		padding: 3px 8px;
		min-height: 24px;
	}

	.mini-panel-content .list-item-row {
		padding: 1px 4px;
		gap: 8px;
		min-height: 21px;
		align-items: center;
	}

	.mini-panel-content input[type="checkbox"] {
		width: 12px;
		height: 12px;
	}

	.mini-panel-content input[type="range"] {
		height: 18px;
	}

	.mini-panel-content .value-number input,
	.mini-panel-content .value-slider input {
		background-color: rgba(0, 0, 0, 0.3);
		border: 1px solid rgba(74, 74, 90, 0.5);
		font-size: 10px;
	}

	.mini-panel-content .value-number input:focus,
	.mini-panel-content .value-slider input:focus {
		border-color: var(--color-accent);
	}

	.mini-panel-content .value-slider {
		gap: 6px;
	}

	/* Compact nested items */
	.mini-panel-content .list-item .list-item {
		margin-left: 8px;
	}

	.mini-panel-content .list-item .list-item .item-row,
	.mini-panel-content .list-item .list-item .list-item-row {
		padding: 2px 6px;
		min-height: 22px;
	}

	/* Compact collapsible headers */
	.mini-panel-content .collapsible .item-row,
	.mini-panel-content .list-item-row.collapsible {
		padding: 2px 8px;
		font-weight: 600;
		min-height: 16px;
		display: flex;
		align-items: center;
		line-height: 1;
	}

	.mini-panel-content .collapsible-icon {
		font-size: 10px;
		width: 14px;
		height: 14px;
	}

	.mini-panel-content .param-control input[type="range"] {
		height: 12px;
		margin-top: 1px;
		padding-top: 5px;
		user-select: none;
		-webkit-user-select: none;
		outline: none;
	}

	.mini-panel-content .param-control input[type="range"]::-webkit-slider-thumb {
		width: 14px;
		height: 14px;
		margin-top: -5px;
		user-select: none;
		-webkit-user-select: none;
	}

	.mini-panel-content .param-control input[type="range"]::-moz-range-thumb {
		width: 14px;
		height: 14px;
		user-select: none;
		-moz-user-select: none;
	}

	.mini-panel-content .list-children-container {
		padding-left: 0;
	}

	.mini-panel-content .param-control input[type="number"] {
		flex-basis: 60px !important;
	}

	.mini-panel-content .param-control {
		align-items: center;
	}

	.mini-panel-content .param-control select {
		font-size: 11px;
	}

	.mini-panel-content .list-item-wrapper {
		margin-top: 0;
		margin-bottom: 0;
	}

	.profiler-panel {
		position: absolute;
		z-index: 1001 !important;
		bottom: 0;
		left: 0;
		right: 0;
		height: 350px;
		background-color: var(--profiler-background);
		backdrop-filter: blur(8px);
		border-top: 2px solid var(--profiler-border);
		color: var(--text-primary);
		display: flex;
		flex-direction: column;
		z-index: 1000;
		/*box-shadow: 0 -5px 25px rgba(0, 0, 0, 0.5);*/
		transform: translateY(100%);
		transition: transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94), height 0.3s ease-out, width 0.3s ease-out;
		font-family: var(--font-mono);
	}

	.profiler-panel.resizing,
	.profiler-panel.dragging {
		transition: none;
	}

	.profiler-panel.visible {
		transform: translateY(0);
	}

	.profiler-panel.maximized {
		height: 100%;
		z-index: 10000 !important;
	}

	/* Position-specific styles */
	.profiler-panel.position-top {
		bottom: auto;
		top: 0;
		border-top: none;
		border-bottom: 2px solid var(--profiler-border);
		transform: translateY(-100%);
	}

	.profiler-panel.position-top.visible {
		transform: translateY(0);
	}

	.profiler-panel.position-bottom {
		/* Default position - already defined above */
	}

	.profiler-panel.position-left {
		top: 0;
		bottom: 0;
		left: 0;
		right: auto;
		width: 350px;
		height: 100%;
		border-top: none;
		border-right: 2px solid var(--profiler-border);
		transform: translateX(-100%);
	}

	.profiler-panel.position-left.visible {
		transform: translateX(0);
	}

	.profiler-panel.position-right {
		top: 0;
		bottom: 0;
		left: auto;
		right: 0;
		width: 350px;
		height: 100%;
		border-top: none;
		border-left: 2px solid var(--profiler-border);
		transform: translateX(100%);
	}

	.profiler-panel.position-right.visible {
		transform: translateX(0);
	}

	.profiler-panel.position-floating {
		border: 2px solid var(--profiler-border);
		border-radius: 8px;
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
		transform: none !important;
		overflow: hidden;
	}

	.profiler-panel.position-floating.visible {
		transform: none !important;
	}

	.profiler-panel.position-floating .profiler-header {
		border-radius: 6px 6px 0 0;
	}

	.profiler-panel.position-floating .panel-resizer {
		bottom: 0;
		right: 0;
		top: auto;
		left: auto;
		width: 16px;
		height: 16px;
		cursor: nwse-resize;
		border-radius: 0 0 6px 0;
	}

	.profiler-panel.position-floating .panel-resizer::after {
		content: '';
		position: absolute;
		right: 2px;
		bottom: 2px;
		width: 10px;
		height: 10px;
		background: linear-gradient(135deg, transparent 0%, transparent 45%, var(--profiler-border) 45%, var(--profiler-border) 55%, transparent 55%);
	}


	.panel-resizer {
		position: absolute;
		top: -2px;
		left: 0;
		width: 100%;
		height: 5px;
		cursor: ns-resize;
		z-index: 1001;
		touch-action: none;
	}

	.profiler-panel.position-top .panel-resizer {
		top: auto;
		bottom: -2px;
	}

	.profiler-panel.position-left .panel-resizer {
		top: 0;
		left: auto;
		right: -2px;
		width: 5px;
		height: 100%;
		cursor: ew-resize;
	}

	.profiler-panel.position-right .panel-resizer {
		top: 0;
		left: -2px;
		right: auto;
		width: 5px;
		height: 100%;
		cursor: ew-resize;
	}

	.profiler-header {
		display: flex;
		background-color: var(--profiler-header-background);
		border-bottom: 1px solid var(--profiler-border);
		flex-shrink: 0;
		justify-content: space-between;
		align-items: stretch;

		overflow-x: auto;
		overflow-y: hidden;
		width: calc(100% - 120px);
		height: 32px;
		user-select: none;
		-webkit-user-select: none;
	}

	.profiler-panel.has-horizontal-scroll .profiler-header {
		height: 38px;
	}

	/* Adjust header width based on panel position */
	.profiler-panel.position-right .profiler-header,
	.profiler-panel.position-left .profiler-header {
		width: calc(100% - 120px);
	}

	.profiler-panel.position-bottom .profiler-header,
	.profiler-panel.position-top .profiler-header {
		width: calc(100% - 120px);
	}

	/* Adjust header width when position toggle button is hidden (mobile) */
	.profiler-panel.hide-position-toggle .profiler-header {
		width: calc(100% - 80px);
	}

	/* Adjust header width when maximized (floating position toggle button is hidden) */
	.profiler-panel.maximized .profiler-header {
		width: calc(100% - 80px);
	}

	/* ===== RULES FOR WHEN THERE ARE NO TABS ===== */

	/* Horizontal mode (bottom/top) without tabs */
	.profiler-panel.position-bottom.no-tabs:not(.maximized),
	.profiler-panel.position-top.no-tabs:not(.maximized) {
		height: 32px !important;
		min-height: 32px !important;
	}

	.profiler-panel.position-bottom.no-tabs .profiler-header,
	.profiler-panel.position-top.no-tabs .profiler-header {
		width: 100%;
		height: 32px;
		border-bottom: none;
	}

	.profiler-panel.position-bottom.no-tabs .profiler-content-wrapper,
	.profiler-panel.position-top.no-tabs .profiler-content-wrapper {
		display: none;
	}

	.profiler-panel.position-bottom.no-tabs .panel-resizer,
	.profiler-panel.position-top.no-tabs .panel-resizer {
		display: none;
	}

	/* Vertical mode (right/left) without tabs */
	.profiler-panel.position-right.no-tabs:not(.maximized),
	.profiler-panel.position-left.no-tabs:not(.maximized) {
		width: 40px !important;
		min-width: 40px !important;
	}

	/* Vertical layout for header when no tabs */
	.profiler-panel.position-right.no-tabs .profiler-header,
	.profiler-panel.position-left.no-tabs .profiler-header {
		width: 100%;
		flex-direction: column;
		height: 100%;
		border-bottom: none;
	}

	/* Vertical layout for controls when no tabs */
	.profiler-panel.position-right.no-tabs .profiler-controls,
	.profiler-panel.position-left.no-tabs .profiler-controls {
		position: static;
		flex-direction: column-reverse;
		justify-content: flex-end;
		width: 100%;
		height: 100%;
		border-bottom: none;
		border-left: none;
		background: transparent;
	}

	.profiler-panel.position-right.no-tabs .profiler-controls button,
	.profiler-panel.position-left.no-tabs .profiler-controls button {
		width: 100%;
		height: 40px;
		border-left: none;
		border-top: none;
		border-bottom: 1px solid var(--profiler-border);
	}

	.profiler-panel.position-right.no-tabs .profiler-content-wrapper,
	.profiler-panel.position-left.no-tabs .profiler-content-wrapper {
		display: none;
	}

	.profiler-panel.position-right.no-tabs .profiler-tabs,
	.profiler-panel.position-left.no-tabs .profiler-tabs {
		display: none;
		padding-left: 2px;
	}

	.profiler-panel.position-right.no-tabs .panel-resizer,
	.profiler-panel.position-left.no-tabs .panel-resizer {
		display: none;
	}

	/* Hide position toggle on mobile without tabs */
	.profiler-panel.hide-position-toggle.position-right.no-tabs:not(.maximized),
	.profiler-panel.hide-position-toggle.position-left.no-tabs:not(.maximized) {
		width: 40px !important;
		min-width: 40px !important;
	}

	/* Hide drag indicator on mobile devices */
	.profiler-panel.is-mobile .tab-btn.active::before {
		display: none;
	}

	.profiler-header::-webkit-scrollbar,
	.profiler-tabs::-webkit-scrollbar,
	.profiler-content::-webkit-scrollbar,
	.detached-tab-content::-webkit-scrollbar,
	.console-log::-webkit-scrollbar,
	.timelineTrack::-webkit-scrollbar,
	.list-scroll-wrapper::-webkit-scrollbar {
		width: 4px;
		height: 4px;
	}

	.profiler-header::-webkit-scrollbar-track,
	.profiler-tabs::-webkit-scrollbar-track,
	.profiler-content::-webkit-scrollbar-track,
	.detached-tab-content::-webkit-scrollbar-track,
	.console-log::-webkit-scrollbar-track,
	.timelineTrack::-webkit-scrollbar-track,
	.list-scroll-wrapper::-webkit-scrollbar-track {
		background: transparent;
	}

	.profiler-header::-webkit-scrollbar-thumb,
	.profiler-tabs::-webkit-scrollbar-thumb,
	.profiler-content::-webkit-scrollbar-thumb,
	.detached-tab-content::-webkit-scrollbar-thumb,
	.console-log::-webkit-scrollbar-thumb,
	.timelineTrack::-webkit-scrollbar-thumb,
	.list-scroll-wrapper::-webkit-scrollbar-thumb {
		background-color: rgba(255, 255, 255, 0.15);
		border-radius: 2px;
	}

	.profiler-header::-webkit-scrollbar-thumb:hover,
	.profiler-tabs::-webkit-scrollbar-thumb:hover,
	.profiler-content::-webkit-scrollbar-thumb:hover,
	.detached-tab-content::-webkit-scrollbar-thumb:hover,
	.console-log::-webkit-scrollbar-thumb:hover,
	.timelineTrack::-webkit-scrollbar-thumb:hover,
	.list-scroll-wrapper::-webkit-scrollbar-thumb:hover {
		background-color: rgba(255, 255, 255, 0.3);
	}

	.profiler-header::-webkit-scrollbar-corner,
	.profiler-tabs::-webkit-scrollbar-corner,
	.profiler-content::-webkit-scrollbar-corner,
	.detached-tab-content::-webkit-scrollbar-corner,
	.console-log::-webkit-scrollbar-corner,
	.timelineTrack::-webkit-scrollbar-corner,
	.list-scroll-wrapper::-webkit-scrollbar-corner {
		background: transparent;
	}

	.profiler-header,
	.profiler-tabs,
	.profiler-content,
	.detached-tab-content,
	.console-log,
	.timelineTrack,
	.list-scroll-wrapper {
		scrollbar-width: thin;
		scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
	}

	.profiler-panel.dragging .profiler-header {
		cursor: grabbing !important;
	}

	.profiler-panel.dragging {
		opacity: 0.8;
	}

	.profiler-tabs {
		display: flex;
		cursor: grab;
		position: relative;
		margin-left: 2px;
	}

	.profiler-tabs:active {
		cursor: grabbing;
	}


	.profiler-controls {
		display: flex;
		position: absolute;
		right: 0;
		top: 0;
		height: 32px;
		background: var(--profiler-header-background);
		border-bottom: 1px solid var(--profiler-border);
	}

	.profiler-panel.has-horizontal-scroll .profiler-controls {
		height: 38px;
	}

	.tab-btn {
		position: relative;
		background: transparent;
		border: none;
		/*border-right: 1px solid var(--profiler-border);*/
		color: var(--text-secondary);
		padding: 0 15px 2px 15px;
		height: 100%;
		box-sizing: border-box;
		cursor: default;
		display: flex;
		align-items: center;
		font-family: var(--font-family);
		font-weight: 600;
		font-size: 13px;
		user-select: none;
		transition: opacity 0.2s, transform 0.2s;
		touch-action: pan-x;
		white-space: nowrap;
	}

	.tab-btn.active {
		border-bottom: 2px solid var(--color-accent);
		color: white;
	}

	.tab-btn.active::before {
		content: '';
		position: absolute;
		left: 2px;
		top: 50%;
		transform: translateY(-50%);
		width: 8px;
		height: 14px;
		background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg width='8' height='14' viewBox='0 0 8 14' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='2' cy='3' r='1' fill='%234a4a5a'/%3E%3Ccircle cx='2' cy='7' r='1' fill='%234a4a5a'/%3E%3Ccircle cx='2' cy='11' r='1' fill='%234a4a5a'/%3E%3Ccircle cx='6' cy='3' r='1' fill='%234a4a5a'/%3E%3Ccircle cx='6' cy='7' r='1' fill='%234a4a5a'/%3E%3Ccircle cx='6' cy='11' r='1' fill='%234a4a5a'/%3E%3C/svg%3E");
		background-repeat: no-repeat;
		background-position: center;
		opacity: 0.6;
	}

	.tab-btn.no-detach.active::before {
		display: none;
	}

	.floating-btn,
	.maximize-btn,
	.hide-panel-btn {
		background: transparent;
		border: none;
		border-left: 1px solid var(--profiler-border);
		color: var(--text-secondary);
		width: 40px;
		height: 100%;
		cursor: pointer;
		transition: all 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	/* Disable transitions in vertical mode to avoid broken animations */
	.profiler-panel.position-right .floating-btn,
	.profiler-panel.position-right .maximize-btn,
	.profiler-panel.position-right .hide-panel-btn,
	.profiler-panel.position-left .floating-btn,
	.profiler-panel.position-left .maximize-btn,
	.profiler-panel.position-left .hide-panel-btn {
		transition: background-color 0.2s, color 0.2s;
	}

	.floating-btn:hover,
	.maximize-btn:hover,
	.hide-panel-btn:hover {
		background-color: rgba(255, 255, 255, 0.1);
		color: var(--text-primary);
	}

	/* Hide maximize button when there are no tabs */
	.profiler-panel.position-right.no-tabs .maximize-btn,
	.profiler-panel.position-left.no-tabs .maximize-btn,
	.profiler-panel.position-bottom.no-tabs .maximize-btn,
	.profiler-panel.position-top.no-tabs .maximize-btn {
		display: none !important;
	}

	/* Hide floating button when maximized */
	.profiler-panel.maximized .floating-btn {
		display: none !important;
	}

	.profiler-content-wrapper {
		flex-grow: 1;
		overflow: hidden;
		position: relative;
	}

	.profiler-content {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		overflow-y: auto;
		font-size: 13px;
		visibility: hidden;
		opacity: 0;
		transition: opacity 0.2s, visibility 0.2s;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		user-select: none;
		-webkit-user-select: none;
	}

	.profiler-content.active {
		visibility: visible;
		opacity: 1;
	}

	.profiler-content {
		overflow: auto; /* make sure scrollbars can appear */
	}


	.list-item-row {
		display: grid;
		grid-template-columns: var(--list-grid-template, none);
		align-items: center;
		padding: 4px 8px;
		border-radius: 3px;
		transition: background-color 0.2s;
		gap: 10px;
		border-bottom: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.parameters .list-item-row {
		min-height: 23px;
	}

	.mini-panel-content .parameters .list-item-row {
		min-height: 21px;
	}

	.list-item-wrapper {
		margin-top: 2px;
		margin-bottom: 2px;
		user-select: none;
		-webkit-user-select: none;
	}

	.list-item-wrapper:has(> .list-item-row .graph-container) {
		margin-left: -1.5em;
	}

	.list-item-wrapper:first-child {
		/*margin-top: 0;*/
	}

	.list-item-wrapper:not(.header-wrapper):nth-child(odd) > .list-item-row {
		background-color: rgba(0,0,0,0.1);
	}

	.list-item-wrapper.header-wrapper>.list-item-row {
		color: var(--color-accent);
		background-color: rgba(0, 170, 255, 0.1);
	}

	.list-item-wrapper.header-wrapper>.list-item-row>.list-item-cell:first-child {
		font-weight: 600;
	}

	.list-item-row.collapsible,
	.list-item-row.actionable {
		cursor: pointer;
	}

	.list-item-row.collapsible {
		background-color: rgba(0, 170, 255, 0.15) !important;
		min-height: 23px;
	}

	.list-item-row.collapsible.alert,
	.list-item-row.alert {
		background-color: rgba(244, 67, 54, 0.1) !important;
	}

	@media (hover: hover) {

		.list-item-row:hover:not(.collapsible):not(.no-hover),
		.list-item-row:hover:not(.no-hover),
		.list-item-row.actionable:hover,
		.list-item-row.collapsible.actionable:hover {
			background-color: rgba(255, 255, 255, 0.05) !important;
		}

		.list-item-row.collapsible:hover {
			background-color: rgba(0, 170, 255, 0.25) !important;
		}

	}

	.list-item-cell {
		white-space: pre;
		display: flex;
		align-items: center;
		user-select: none;
		-webkit-user-select: none;
	}

	.list-item-cell:not(:first-child) {
		justify-content: flex-end;
		font-weight: 600;
	}

	.list-header {
		display: grid;
		grid-template-columns: var(--list-grid-template, none);
		align-items: center;
		padding: 4px 8px;
		font-weight: 600;
		color: var(--text-secondary);
		padding-bottom: 6px;
		border-bottom: 1px solid var(--profiler-border);
		margin-bottom: 5px;
		gap: 10px;
		user-select: none;
		-webkit-user-select: none;
	}

	.list-item-wrapper.section-start {
		margin-top: 5px;
		margin-bottom: 5px;
	}

	.list-header .list-header-cell:not(:first-child) {
		text-align: right;
	}

	.list-children-container {
		padding-left: 1.5em;
		overflow: hidden;
		transition: max-height 0.1s ease-out;
		margin-top: 2px;
	}

	.list-children-container.closed {
		max-height: 0;
		display: none !important;
	}

	.item-toggler {
		display: inline-block;
		margin-right: 0.8em;
		text-align: left;
	}

	.list-item-row.open .item-toggler::before {
		content: '-';
	}

	.list-item-row:not(.open) .item-toggler::before {
		content: '+';
	}

	.list-item-cell .value.good {
		color: var(--color-green);
	}

	.list-item-cell .value.warn {
		color: var(--color-yellow);
	}

	.list-item-cell .value.bad {
		color: var(--color-red);
	}

	.list-scroll-wrapper {
		width: max-content;
		min-width: 100%;
		display: flex;
		flex-direction: column;
		min-height: 100%;
	}

	.list-container.parameters .list-item-row:not(.collapsible) {
	}

	.graph-container {
		width: 100%;
		box-sizing: border-box;
		padding: 8px 0;
		position: relative;
	}

	.graph-svg, .graph-canvas {
		width: 0;
		min-width: 100%;
		height: 80px;
		background-color: var(--profiler-header);
		border: 1px solid var(--profiler-border);
		border-radius: 4px;
		display: block;
	}

	.graph-path {
		stroke-width: 2;
		fill-opacity: 0.4;
	}

	.console-buttons-group {
		display: flex;
		gap: 20px;
	}

	.console-filter-input {
		background-color: var(--profiler-background);
		border: 1px solid var(--profiler-border);
		color: var(--text-primary);
		border-radius: 4px;
		padding: 4px 10px 2px 10px;
		font-family: var(--font-mono);
		flex-grow: 1;
		max-width: 300px;
		border-radius: 15px;
	}

	.console-filter-input:focus {
		outline: none;
		border-color: var(--text-secondary);
	}

	.console-copy-button {
		background: transparent;
		border: none;
		color: var(--text-secondary);
		cursor: pointer;
		padding: 4px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 4px;
		transition: color 0.2s, background-color 0.2s;
	}

	.console-copy-button:hover {
		color: var(--text-primary);
		background-color: var(--profiler-hover);
	}

	.console-copy-button.copied {
		color: var(--color-green);
	}

	.console-log {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px;
		overflow-y: auto;
		flex-grow: 1;
		user-select: text;
		-webkit-user-select: text;
	}

	.log-message {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		padding: 3px 5px;
		border-radius: 3px;
		line-height: 1.5 !important;
	}

	.log-count-badge {
		display: inline-block;
		text-align: center;
		min-width: 14px;
		height: 14px;
		border-radius: 7px;
		padding: 0 3px;
		font-size: 9px;
		font-weight: bold;
		line-height: 14px;
		box-sizing: border-box;
		margin-top: 0;
		flex-shrink: 0;
	}

	.log-icon {
		display: inline-block;
		text-align: center;
		width: 14px;
		height: 14px;
		font-size: 11px;
		line-height: 14px;
		margin-top: 0;
		flex-shrink: 0;
	}

	.log-body {
		flex-grow: 1;
		white-space: pre-wrap;
		word-break: break-all;
	}

	.log-message.info .log-count-badge {
		background-color: rgba(255, 255, 255, 0.12);
		border: 1px solid rgba(255, 255, 255, 0.2);
		color: var(--text-secondary);
	}

	.log-message.warn .log-count-badge {
		background-color: rgba(255, 193, 7, 0.18);
		border: 1px solid rgba(255, 193, 7, 0.35);
		color: var(--color-yellow);
	}

	.log-message.error .log-count-badge {
		background-color: rgba(244, 67, 54, 0.18);
		border: 1px solid rgba(244, 67, 54, 0.35);
		color: #ff8a80;
	}

	.log-message.hidden {
		display: none;
	}

	.log-message.info {
		color: var(--text-primary);
	}

	.log-message.warn {
		color: var(--color-yellow);
	}

	.log-message.error {
		color: #f9dedc;
		background-color: rgba(244, 67, 54, 0.1);
	}

	.log-prefix {
		color: var(--text-secondary);
		margin-right: 8px;
	}

	.log-code {
		background-color: rgba(255, 255, 255, 0.1);
		border-radius: 3px;
		padding: 1px 4px;
	}

	.thumbnail-container {
		display: flex;
		align-items: center;
	}

	.thumbnail-svg {
		width: 40px;
		height: 22.5px;
		flex-shrink: 0;
		margin-right: 8px;
	}

	.param-control {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 10px;
		width: 100%;
	}

	.param-control input,
	.param-control select,
	.param-control button {
		background-color: var(--profiler-background);
		border: 1px solid var(--profiler-border);
		color: var(--text-primary);
		border-radius: 4px;
		padding: 4px 6px;
		padding-bottom: 2px;
		font-family: var(--font-mono);
		width: 100%;
		box-sizing: border-box;
		color-scheme: dark;
	}

	.param-control input:focus {
		outline: none;
		border-color: var(--color-accent);
	}

	.param-control select {
		padding-top: 3px;
		padding-bottom: 1px;
	}

	.param-control input[type="number"] {
		cursor: ns-resize;
	}

	.param-control input[type="color"] {
		padding: 2px;
	}

	.param-control button {
		cursor: pointer;
		transition: background-color 0.2s;
	}

	.param-control button:hover {
		background-color: var(--profiler-header);
	}

	.param-control-vector {
		display: flex;
		gap: 5px;
	}

	.custom-checkbox {
		display: inline-flex;
		align-items: center;
		cursor: pointer;
		gap: 8px;
		will-change: transform;
		font-size: 12px;
	}

	.custom-checkbox input {
		display: none;
	}

	.custom-checkbox .checkmark {
		width: 14px;
		height: 14px;
		border: 1px solid var(--color-accent);
		border-radius: 3px;
		display: inline-flex;
		justify-content: center;
		align-items: center;
		transition: background-color 0.2s, border-color 0.2s;
	}

	.custom-checkbox .checkbox-text {
		font-size: 12px;
		margin-top: 1px;
		color: inherit;
	}

	.custom-checkbox .checkmark::after {
		content: '';
		width: 6px;
		height: 6px;
		background-color: var(--color-accent);
		border-radius: 1px;
		display: block;
		transform: scale(0);
		transition: transform 0.2s;
	}

	.list-container .custom-checkbox .checkmark {
		width: 13px;
		height: 13px;
	}

	.list-container .custom-checkbox .checkmark::after {
		width: 7px;
		height: 7px;
	}

	.custom-checkbox input:checked+.checkmark {
		border-color: var(--color-accent);
	}

	.custom-checkbox input:checked+.checkmark::after {
		transform: scale(1);
	}

	.param-control input[type="range"] {
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: 16px;
		background: var(--profiler-header);
		border-radius: 5px;
		border: 1px solid var(--profiler-border);
		outline: none;
		padding: 0px;
		padding-top: 8px;
	}

	.param-control input[type="range"]::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 18px;
		height: 18px;
		background: var(--profiler-background);
		border: 1px solid var(--color-accent);
		border-radius: 3px;
		cursor: pointer;
		margin-top: -8px;
	}

	.param-control input[type="range"]::-moz-range-thumb {
		width: 18px;
		height: 18px;
		background: var(--profiler-background);
		border: 2px solid var(--color-accent);
		border-radius: 3px;
		cursor: pointer;
	}

	.param-control input[type="range"]::-moz-range-track {
		width: 100%;
		height: 16px;
		background: var(--profiler-header);
		border-radius: 5px;
		border: 1px solid var(--profiler-border);
	}

	/* Override .param-control styles for mini-panel-content */
	.mini-panel-content input,
	.mini-panel-content select,
	.mini-panel-content button {
		padding: 2px 4px;
		height: 21px;
		line-height: 1.4;
		padding-top: 4px;
	}

	.mini-panel-content .param-control input,
	.mini-panel-content .param-control select,
	.mini-panel-content .param-control button {
		background-color: #1e1e24c2;
		line-height: 1.0;
	}

	.mini-panel-content .param-control select {
		padding: 2px 2px;
		padding-top: 3px;
	}

	.mini-panel-content .param-control input[type="number"]::-webkit-outer-spin-button,
	.mini-panel-content .param-control input[type="number"]::-webkit-inner-spin-button {
		-webkit-appearance: none;
		margin: 0;
	}

	.mini-panel-content .param-control input[type="number"] {
		-moz-appearance: textfield;
	}

	.mini-panel-content .list-item-cell span {
		position: relative;
		top: 1px;
		margin-left: 2px;
	}

	.list-container.parameters .list-item-cell:first-child .value {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.list-container.parameters .list-item-cell:first-child .value:has(> .info-icon) {
		position: relative;
		padding-right: 20px;
	}

	.list-container.parameters .list-item-cell:first-child .value > .info-icon {
		position: absolute;
		top: calc(50% - 8px);
		right: 0;
	}

	.mini-panel-content .custom-checkbox .checkmark {
		width: 11px;
		height: 11px;
		margin-bottom: 2px;
		will-change: transform;
	}

	.mini-panel-content .list-container.parameters .list-item-row:not(.collapsible) {
		margin-bottom: 2px;
	}

	.mini-panel-content .list-container.parameters .list-item-wrapper:has(> .list-children-container.closed) + .list-item-wrapper {
		margin-top: 2px;
	}

	.mini-panel-content .list-container.parameters .list-children-container > .list-item-wrapper:first-child:has(> .list-item-row:not(.collapsible)) {
		margin-top: 2px;
	}

	.mini-panel-content .list-container.parameters .list-children-container > .list-item-wrapper:last-child:has(> .list-item-row:not(.collapsible)) {
		margin-bottom: 4px;
	}

	@media screen and (max-width: 450px) and (orientation: portrait) {

		.console-filter-input {
			max-width: 100px;
		}

	}

	/* Touch device optimizations */
	@media (hover: none) and (pointer: coarse) {

		.panel-resizer {
			top: -10px !important;
			height: 20px !important;
		}

		.profiler-panel.position-top .panel-resizer {
			top: auto !important;
			bottom: -10px !important;
			height: 20px !important;
		}

		.profiler-panel.position-left .panel-resizer {
			right: -10px !important;
			width: 20px !important;
			height: 100% !important;
		}

		.profiler-panel.position-right .panel-resizer {
			left: -10px !important;
			width: 20px !important;
			height: 100% !important;
		}

		.detached-tab-resizer-top,
		.detached-tab-resizer-bottom {
			height: 10px !important;
		}

		.detached-tab-resizer-left,
		.detached-tab-resizer-right {
			width: 10px !important;
		}

	}

	.drag-preview-indicator {
		position: absolute;
		background-color: rgba(0, 170, 255, 0.2);
		border: 2px dashed var(--color-accent);
		z-index: 999;
		pointer-events: none;
		transition: all 0.2s ease-out;
	}

	/* Detached Tab Windows */
	.detached-tab-panel {
		position: absolute;
		width: 500px;
		height: 400px;
		background: var(--profiler-background);
		border: 1px solid var(--profiler-border);
		border-radius: 8px;
		box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
		z-index: 1002;
		display: flex;
		flex-direction: column;
		backdrop-filter: blur(10px);
		overflow: hidden;
		opacity: 1;
		visibility: visible;
		transition: opacity 0.2s, visibility 0.2s;
		font-family: var(--font-mono);
		font-size: 13px;
	}


	.detached-tab-header {
		background: var(--profiler-header-background);
		padding: 0 3px 0 10px;
		font-family: var(--font-family);
		font-size: 13px;
		color: var(--text-primary);
		font-weight: 600;
		display: flex;
		justify-content: space-between;
		align-items: center;
		border-bottom: 1px solid var(--profiler-border);
		cursor: grab;
		user-select: none;
		height: 32px;
		flex-shrink: 0;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
		touch-action: none;
	}

	.detached-tab-header:active {
		cursor: grabbing;
	}

	.detached-header-controls {
		display: flex;
		gap: 5px;
	}

	.detached-reattach-btn {
		background: transparent;
		border: none;
		color: var(--text-secondary);
		font-family: var(--font-family);
		font-size: 18px;
		line-height: 1;
		cursor: pointer;
		padding: 4px 8px;
		border-radius: 4px;
		transition: all 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
	}

	.detached-reattach-btn:hover {
		background: rgba(0, 170, 255, 0.2);
		color: var(--color-accent);
	}

	.detached-tab-content {
		flex: 1;
		overflow: hidden;
		position: relative;
		background: var(--profiler-background);
	}


	.detached-tab-content .profiler-content {
		display: flex !important;
		flex-direction: column !important;
		height: 100%;
		visibility: visible !important;
		opacity: 1 !important;
		position: relative !important;
	}

	.detached-tab-content .profiler-content > * {
		font-family: var(--font-mono);
		color: var(--text-primary);
	}

	.detached-tab-resizer {
		position: absolute;
		bottom: 0;
		right: 0;
		width: 20px;
		height: 20px;
		cursor: nwse-resize;
		z-index: 10;
		touch-action: none;
	}

	.detached-tab-resizer::after {
		content: '';
		position: absolute;
		bottom: 2px;
		right: 2px;
		width: 12px;
		height: 12px;
		border-right: 2px solid var(--profiler-border);
		border-bottom: 2px solid var(--profiler-border);
		border-bottom-right-radius: 6px;
		opacity: 0.5;
	}

	.detached-tab-resizer:hover::after {
		opacity: 1;
		border-color: var(--color-accent);
	}

	/* Edge resizers */
	.detached-tab-resizer-top {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 5px;
		cursor: ns-resize;
		z-index: 10;
		touch-action: none;
	}

	.detached-tab-resizer-right {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		width: 5px;
		cursor: ew-resize;
		z-index: 10;
		touch-action: none;
	}

	.detached-tab-resizer-bottom {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		height: 5px;
		cursor: ns-resize;
		z-index: 10;
		touch-action: none;
	}

	.detached-tab-resizer-left {
		position: absolute;
		top: 0;
		left: 0;
		bottom: 0;
		width: 5px;
		cursor: ew-resize;
		z-index: 10;
		touch-action: none;
	}

	/* Input number spin buttons - hide arrows */
	/* Chrome, Safari, Edge, Opera */
	.profiler-panel input[type="number"]::-webkit-outer-spin-button,
	.profiler-panel input[type="number"]::-webkit-inner-spin-button,
	.detached-tab-content input[type="number"]::-webkit-outer-spin-button,
	.detached-tab-content input[type="number"]::-webkit-inner-spin-button {
		-webkit-appearance: none;
		margin: 0;
	}

	/* Firefox */
	.profiler-panel input[type="number"],
	.detached-tab-content input[type="number"] {
		-moz-appearance: textfield;
	}

	.panel-action-btn {
		background: transparent;
		color: var(--text-primary);
		border: 1px solid var(--profiler-border);
		border-radius: 4px;
		padding: 6px 12px;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 12px;
		transition: background-color 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.panel-action-btn:hover {
		background-color: rgba(255, 255, 255, 0.05);
	}

	.node-canvas-wrapper {
		touch-action: none;
	}

	.node-canvas-wrapper .node-canvas-detach-btn {
		position: absolute;
		top: 5px;
		right: 5px;
		background: rgba(30, 30, 36, 0.85);
		border: 1px solid var(--profiler-border);
		color: var(--text-primary);
		border-radius: 4px;
		padding: 4px;
		cursor: pointer;
		opacity: 1;
		transition: background-color 0.2s, border-color 0.2s, color 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 10;
	}

	.node-canvas-wrapper .node-canvas-detach-btn:hover {
		background-color: var(--color-accent);
		border-color: var(--color-accent);
		color: white;
	}

	.node-canvas-wrapper .node-canvas-fullscreen-btn {
		position: absolute;
		bottom: 5px;
		right: 5px;
		background: rgba(30, 30, 36, 0.85);
		border: 1px solid var(--profiler-border);
		color: var(--text-primary);
		border-radius: 4px;
		padding: 4px;
		cursor: pointer;
		opacity: 1;
		transition: background-color 0.2s, border-color 0.2s, color 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 10;
	}

	.node-canvas-wrapper .node-canvas-fullscreen-btn:hover {
		background-color: var(--color-accent);
		border-color: var(--color-accent);
		color: white;
	}

	.profiler-panel.maximized .node-canvas-fullscreen-btn {
		display: none;
	}

	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 32px;
		padding: 4px 6px;
		border-bottom: 1px solid var(--profiler-border);
		background: var(--profiler-header-background);
		flex-shrink: 0;
		box-sizing: border-box;
		gap: 16px;
	}

	.toolbar span {
		color: var(--text-secondary);
		font-size: 12px;
		font-weight: 600;
	}

	.toolbar .custom-checkbox .checkmark {
		width: 12px;
		height: 12px;
		border-radius: 4px;
	}

	.viewer-content .toolbar {
		justify-content: flex-end;
	}

	.viewer-back-btn {
		background: transparent;
		border: none;
		color: var(--text-secondary);
		cursor: pointer;
		font-size: 16px;
		line-height: 1;
		padding: 4px 8px;
		border-radius: 4px;
		margin-right: auto;
		transition: color 0.2s, background-color 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.viewer-back-btn:hover {
		color: var(--text-primary);
		background-color: rgba(255, 255, 255, 0.05);
	}

	select {
		color-scheme: dark;
	}

	select option,
	option {
		background-color: #1e1e24;
		color: var(--text-primary);
	}

	.select {
		background: var(--profiler-background);
		border: 1px solid var(--profiler-border);
		color: var(--text-primary);
		border-radius: 4px;
		padding: 4px 16px 2px 6px;
		font-family: var(--font-mono);
		font-size: 12px;
		outline: none;
		cursor: pointer;
		color-scheme: dark;
		appearance: none;
		-webkit-appearance: none;
		-moz-appearance: none;
		background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23e0e0e0' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
		background-repeat: no-repeat;
		background-position: right 5px center;
		background-size: 10px;
	}

	.select:focus {
		border-color: var(--color-accent);
	}

	.full-viewer-container {
		display: none;
		flex-grow: 1;
		width: 100%;
		height: 100%;
		overflow: hidden;
		position: relative;
		touch-action: none;
	}

	.node-canvas-wrapper .node-canvas-split-btn {
		position: absolute;
		top: 5px;
		left: 5px;
		background: rgba(30, 30, 36, 0.85);
		border: 1px solid var(--profiler-border);
		color: var(--text-primary);
		border-radius: 4px;
		padding: 4px;
		cursor: pointer;
		opacity: 1;
		transition: background-color 0.2s, border-color 0.2s, color 0.2s;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 10;
	}

	.node-canvas-wrapper .node-canvas-split-btn:hover {
		background-color: var(--color-accent);
		border-color: var(--color-accent);
		color: white;
	}

	.node-canvas-wrapper .node-canvas-split-btn.active,
	.node-canvas-wrapper .node-canvas-fullscreen-btn.active {
		background-color: var(--color-accent) !important;
		border-color: var(--color-accent) !important;
		color: white !important;
	}

	.split-screen-overlay {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		pointer-events: none !important;
		z-index: 999;
		touch-action: none;
		overflow: hidden;
	}

	.split-screen-line {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 1px;
		left: 50%;
		background-color: transparent;
		/*background-color: rgba(255, 255, 255, 0.25);
		box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);*/
		cursor: ew-resize;
		pointer-events: auto !important;
		z-index: 10;
		touch-action: none;
		transition: background-color 0.15s ease-out;
	}

	.split-screen-line:hover,
	.split-screen-line:active,
	.split-screen-line.active {
		background-color: var(--color-accent);
	}

	.split-screen-line::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: -12px;
		width: 25px;
		background: transparent;
		cursor: ew-resize;
	}

	/* Grid Mode styles for List component */
	.list-scroll-wrapper:has(> .list-container.grid-mode) {
		width: 100% !important;
	}

	.list-container.grid-mode {
		min-width: 0 !important;
		width: 100% !important;
		box-sizing: border-box;
	}

	.list-container.grid-mode .list-header {
		display: none !important;
	}

	.list-container.grid-mode .list-children-container {
		display: flex;
		flex-wrap: wrap;
		gap: 15px;
		padding-left: 0 !important;
		margin-top: 10px;
		margin-bottom: 15px;
		width: 100%;
		box-sizing: border-box;
	}

	.list-container.grid-mode .list-children-container > .list-item-wrapper {
		display: inline-block;
		width: 160px;
		margin: 0;
	}

	.list-container.grid-mode .list-children-container > .list-item-wrapper > .list-item-row {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		/*background-color: var(--profiler-header);
		border: 1px solid var(--profiler-border);*/
		border-radius: 6px;
		padding: 8px;
		gap: 8px;
		width: 100%;
		box-sizing: border-box;
		grid-template-columns: none !important;
	}

	.list-container.grid-mode .list-children-container > .list-item-wrapper > .list-item-row > .list-item-cell:first-child {
		width: 140px;
		height: 140px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
	}

	.list-container.grid-mode .list-children-container > .list-item-wrapper > .list-item-row > .list-item-cell:not(:first-child) {
		width: 100%;
		text-align: center !important;
		font-size: 11px;
		font-weight: 500;
		color: var(--text-primary);
		white-space: normal;
		word-break: break-all;
		justify-content: center !important;
	}

	/* Timeline Info & Details */
	.timeline-detail-block {
		font-size: 11px;
		margin-left: 8px;
		color: var(--text-secondary);
		opacity: 1;
	}

	.timeline-detail-key,
	.timeline-detail-sep,
	.timeline-call-count {
		opacity: 0.5;
	}

	.timeline-detail-value {
		color: var(--text-secondary);
		opacity: 1;
	}

	.timeline-info-group {
		display: inline-flex;
		align-items: center;
		margin-left: 12px;
		flex-shrink: 0;
	}

	.timeline-info-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		margin-right: 6px;
		flex-shrink: 0;
	}

	.timeline-info-dot.fps {
		background-color: var(--color-fps);
	}

	.timeline-info-dot.call {
		background-color: var(--color-call);
	}

	.timeline-info-dot.red {
		background-color: var(--color-red);
	}

}
`,n=document.createElement("style");t&&(n.nonce=t),n.textContent=i,e.appendChild(n)}}class p{constructor(e=512){this.maxPoints=e,this.lines={},this.limit=0,this.limitIndex=0,this.domElement=document.createElement("canvas"),this.domElement.setAttribute("class","graph-canvas"),this.ctx=this.domElement.getContext("2d"),this.width=0,this.height=0,this.devicePixelRatio=window.devicePixelRatio||1}resize(e,t){this.width=e,this.height=t,this.devicePixelRatio=window.devicePixelRatio||1,this.domElement.width=e*this.devicePixelRatio,this.domElement.height=t*this.devicePixelRatio,this.draw()}addLine(e,t){this.lines[e]={color:t,resolved:null,points:[]}}addPoint(e,t){let i=this.lines[e];i&&(i.points.push(t),i.points.length>this.maxPoints&&i.points.shift(),t>this.limit&&(this.limit=t,this.limitIndex=0))}resetLimit(){this.limit=0,this.limitIndex=0}update(){let e=this.domElement.clientWidth,t=this.domElement.clientHeight;0!==e&&0!==t&&(e!==this.width||t!==this.height?this.resize(e,t):this.draw(),this.limitIndex++>this.maxPoints&&this.resetLimit())}draw(){let e=this.ctx,t=this.devicePixelRatio,i=this.width,n=this.height;if(e.clearRect(0,0,i*t,n*t),0===i||0===n)return;e.save(),e.scale(t,t);let s=i/(this.maxPoints-1);for(let t in this.lines){let r=this.lines[t];if(0===r.points.length)continue;r.resolved||(r.resolved=this._resolveColor(r.color));let a=r.resolved,o=a?a.color:"#ffffff",l=i-(r.points.length-1)*s,d=o;if(n>0){let t=e.createLinearGradient(0,0,0,n);t.addColorStop(0,o),t.addColorStop(1,a&&a.transparent||"rgba(0,0,0,0)"),d=t}e.fillStyle=d,e.globalAlpha=.4,e.beginPath(),e.moveTo(l,n);for(let t=0;t<r.points.length;t++){let i=l+t*s,a=0===this.limit?n:n-r.points[t]/this.limit*n;e.lineTo(i,a)}e.lineTo(l+(r.points.length-1)*s,n),e.closePath(),e.fill(),e.strokeStyle=o,e.lineWidth=2,e.globalAlpha=1,e.beginPath();for(let t=0;t<r.points.length;t++){let i=l+t*s,a=0===this.limit?n:n-r.points[t]/this.limit*n;0===t?e.moveTo(i,a):e.lineTo(i,a)}e.stroke()}e.restore()}_resolveColor(e){let t=e;if(e.startsWith("var(")){let i=e.slice(4,-1).trim();if(!(t=getComputedStyle(this.domElement).getPropertyValue(i).trim()))return null}let i="rgba(0,0,0,0)";if(t.startsWith("#"))i=t.substring(0,7)+"00";else if(t.startsWith("rgb")){let e=t.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)$/);e&&(i=`rgba(${e[1]}, ${e[2]}, ${e[3]}, 0)`)}return{color:t,transparent:i}}dispose(){}}let c="threejs-inspector";function m(e){if("u"<typeof localStorage)return{};let t=JSON.parse(localStorage.getItem(c)||"{}");return t.version!==i.Tu||t.settings&&"url"===t.settings.storage&&t.settings.url!==location.href?(localStorage.removeItem(c),{}):t[e]||{}}function u(e,t){if("u"<typeof localStorage)return;let n=JSON.parse(localStorage.getItem(c)||"{}");null===t?delete n[e]:n[e]=t,n.settings=n.settings||{},n.settings.url=n.settings.url||location.href,n.settings.storage=n.settings.storage||"url",n.version=i.Tu,localStorage.setItem(c,JSON.stringify(n))}class g extends d.q7{constructor(e,t={}){super(),this.inspector=e,this.nonce=t.nonce??e?.nonce??null,this.tabs={},this.activeTabId=null,this.isResizing=!1,this.lastHeightBottom=350,this.lastWidthRight=450,this.position="bottom",this.detachedWindows=[],this.maxZIndex=1002,this.nextTabOriginalIndex=0,this.horizontalAlign="right",this.verticalAlign="top",this.setupShell(),this.setupResizing(),h.init(this.domElement,this.nonce),this.updateWidgetPosition(),this.setupWindowResizeListener(),this.setupOrientationListener(),this.checkHeaderScroll(),this.panel.addEventListener("transitionend",e=>{e.target===this.panel&&("width"===e.propertyName||"height"===e.propertyName||"transform"===e.propertyName)&&this.checkHeaderScroll()})}getSize(){return!1===this.panel.classList.contains("visible")||this.panel.classList.contains("no-tabs")?{width:0,height:0}:"right"===this.position?{width:this.panel.offsetWidth,height:0}:{width:0,height:this.panel.offsetHeight}}get isMobile(){return this.detectMobile()}get isSmallScreen(){return window.innerWidth<=768}detectMobile(){let e=navigator.userAgent||navigator.vendor||window.opera,t=/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(e),i="ontouchstart"in window||navigator.maxTouchPoints>0;return t||i&&this.isSmallScreen}setupOrientationListener(){let e=()=>{if(!this.isMobile)return;let e=window.innerWidth>window.innerHeight?"right":"bottom";this.position!==e&&this.setPosition(e)};e(),window.addEventListener("orientationchange",e),window.addEventListener("resize",e)}setupWindowResizeListener(){let e=()=>{this.detachedWindows.forEach(e=>{this.constrainWindowToBounds(e.panel)})},t=()=>{if(this.panel.classList.contains("maximized"))return;let e=window.innerWidth,t=window.innerHeight;if("bottom"===this.position){let e=this.panel.offsetHeight,i=t-50;e>i&&(this.panel.style.height=`${i}px`,this.lastHeightBottom=i)}else if("right"===this.position){let t=this.panel.offsetWidth,i=e-50;t>i&&(this.panel.style.width=`${i}px`,this.lastWidthRight=i)}};window.addEventListener("resize",()=>{this.isSmallScreen?(this.floatingBtn.style.display="none",this.panel.classList.add("hide-position-toggle")):(this.floatingBtn.style.display="",this.panel.classList.remove("hide-position-toggle")),this.isMobile?this.panel.classList.add("is-mobile"):this.panel.classList.remove("is-mobile"),e(),t(),this.checkHeaderScroll(),this.notifyLayoutChange()})}constrainWindowToBounds(e){let t=window.innerWidth,i=window.innerHeight,n=e.offsetWidth,s=e.offsetHeight,r=parseFloat(e.style.left)||e.offsetLeft||0,a=parseFloat(e.style.top)||e.offsetTop||0,o=n/2,l=s/2;r+n>t+o&&(r=t+o-n),r<-o&&(r=-o),a+s>i+l&&(a=i+l-s),a<-l&&(a=-l),e.style.left=`${r}px`,e.style.top=`${a}px`}setupShell(){this.domElement=document.createElement("div"),this.domElement.classList.add("three-inspector"),this.domElement.addEventListener("keydown",e=>e.stopPropagation()),this.domElement.addEventListener("keyup",e=>e.stopPropagation()),this.toggleButton=document.createElement("button"),this.toggleButton.classList.add("profiler-toggle"),this.toggleButton.innerHTML=`
<span class="builtin-tabs-container"></span>
<span class="toggle-text">
	<span class="fps-counter">-</span>
	<span class="fps-label">FPS</span>
</span>
<span class="toggle-icon">
	<svg  xmlns="http://www.w3.org/2000/svg"  width="24"  height="24"  viewBox="0 0 24 24"  fill="none"  stroke="currentColor"  stroke-width="2"  stroke-linecap="round"  stroke-linejoin="round"  class="icon icon-tabler icons-tabler-outline icon-tabler-device-ipad-horizontal-search"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M11.5 20h-6.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v5.5" /><path d="M9 17h2" /><path d="M18 18m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" /><path d="M20.2 20.2l1.8 1.8" /></svg>
	<span class="console-badge-container">
		<span class="console-badge error">0</span>
		<span class="console-badge warn">0</span>
	</span>
</span>
`,this.toggleButton.onclick=()=>this.togglePanel(),this.toggleButton.querySelector(".console-badge.error").style.display="none",this.toggleButton.querySelector(".console-badge.warn").style.display="none",this.builtinTabsContainer=this.toggleButton.querySelector(".builtin-tabs-container"),this.miniPanel=document.createElement("div"),this.miniPanel.classList.add("profiler-mini-panel"),this.miniPanel.className="profiler-mini-panel",this.panel=document.createElement("div"),this.panel.classList.add("profiler-panel");let e=document.createElement("div");e.className="profiler-header",e.addEventListener("wheel",t=>{0!==t.deltaY&&(t.preventDefault(),e.scrollLeft+=.25*t.deltaY)},{passive:!1}),this.tabsContainer=document.createElement("div"),this.tabsContainer.className="profiler-tabs";let t=document.createElement("div");t.className="profiler-controls",this.floatingBtn=document.createElement("button"),this.floatingBtn.classList.add("floating-btn"),this.floatingBtn.title="Switch to Right Side",this.floatingBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line></svg>',this.floatingBtn.onclick=()=>this.togglePosition(),this.isSmallScreen&&(this.floatingBtn.style.display="none",this.panel.classList.add("hide-position-toggle")),this.isMobile&&this.panel.classList.add("is-mobile"),this.maximizeBtn=document.createElement("button"),this.maximizeBtn.classList.add("maximize-btn"),this.maximizeBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',this.maximizeBtn.onclick=()=>this.toggleMaximize();let i=document.createElement("button");i.classList.add("hide-panel-btn"),i.textContent="-",i.onclick=()=>this.togglePanel(),t.append(this.floatingBtn,this.maximizeBtn,i),e.append(this.tabsContainer,t),this.contentWrapper=document.createElement("div"),this.contentWrapper.className="profiler-content-wrapper";let n=document.createElement("div");n.className="panel-resizer",this.panel.append(n,e,this.contentWrapper),this.domElement.append(this.toggleButton,this.miniPanel,this.panel),this.panel.classList.add(`position-${this.position}`),"right"===this.position&&(this.toggleButton.classList.add("position-right"),this.miniPanel.classList.add("position-right")),this.toggleGraph=new p(80),this.toggleGraph.addLine("fps","#4c4c6bff"),this.toggleGraph.domElement.className="profiler-toggle-graph",this.toggleButton.appendChild(this.toggleGraph.domElement)}setupResizing(){let e=this.panel.querySelector(".panel-resizer"),t=t=>{this.isResizing=!0,this.panel.classList.add("resizing"),e.setPointerCapture(t.pointerId);let i=t.clientX,n=t.clientY,s=this.panel.offsetHeight,r=this.panel.offsetWidth,a=e=>{if(!this.isResizing)return;e.preventDefault();let t=e.clientX,a=e.clientY;if("bottom"===this.position){let e=s-(a-n);e>100&&e<window.innerHeight-50&&(this.panel.style.height=`${e}px`)}else if("right"===this.position){let e=r-(t-i);e>200&&e<window.innerWidth-50&&(this.panel.style.width=`${e}px`)}this.dispatchEvent({type:"resize"}),this.checkHeaderScroll()},o=()=>{this.isResizing=!1,this.panel.classList.remove("resizing"),e.removeEventListener("pointermove",a),e.removeEventListener("pointerup",o),e.removeEventListener("pointercancel",o),this.panel.classList.contains("maximized")||("bottom"===this.position?this.lastHeightBottom=this.panel.offsetHeight:"right"===this.position&&(this.lastWidthRight=this.panel.offsetWidth),this.saveLayout())};e.addEventListener("pointermove",a),e.addEventListener("pointerup",o),e.addEventListener("pointercancel",o)};e.addEventListener("pointerdown",t)}toggleMaximize(){this.panel.classList.contains("maximized")?(this.panel.classList.remove("maximized"),this.domElement.classList.remove("maximized"),"bottom"===this.position?(this.panel.style.height=`${this.lastHeightBottom}px`,this.panel.style.width="100%"):"right"===this.position&&(this.panel.style.height="100%",this.panel.style.width=`${this.lastWidthRight}px`),this.maximizeBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>'):("bottom"===this.position?this.lastHeightBottom=this.panel.offsetHeight:"right"===this.position&&(this.lastWidthRight=this.panel.offsetWidth),this.panel.classList.add("maximized"),this.domElement.classList.add("maximized"),"bottom"===this.position?(this.panel.style.height="100%",this.panel.style.width="100%"):"right"===this.position&&(this.panel.style.height="100%",this.panel.style.width="100%"),this.maximizeBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>'),this.updateWidgetPosition(),this.dispatchEvent({type:"resize"})}hide(){this.miniPanel.classList.remove("visible"),this.miniPanel.querySelectorAll(".mini-panel-content").forEach(e=>{e.style.display="none"}),this.builtinTabsContainer.querySelectorAll(".builtin-tab-btn").forEach(e=>{e.classList.remove("active")})}show(e){if(this.hide(),e.builtinButton.classList.add("active"),!e.miniContent.firstChild)for(;e.content.firstChild;)e.miniContent.appendChild(e.content.firstChild);e.miniContent.style.display="block",this.miniPanel.classList.add("visible")}addTab(e){this.tabs[e.id]=e,e.originalIndex=this.nextTabOriginalIndex++,!1===e.allowDetach&&e.button.classList.add("no-detach"),e.onVisibilityChange=()=>this.updatePanelSize(),this.setupTabDragAndDrop(e),e.builtin||this.tabsContainer.appendChild(e.button),this.contentWrapper.appendChild(e.content),e.isVisible||(e.button.style.display="none",e.content.style.display="none"),e.builtin&&this.addBuiltinTab(e),e.profiler=this,this.updatePanelSize(),this.activeTabId&&e.id===this.activeTabId&&this.setActiveTab(e.id)}addBuiltinTab(e){let t=document.createElement("button");t.className="builtin-tab-btn",e.icon?t.innerHTML=e.icon:t.textContent=e.button.textContent.charAt(0).toUpperCase(),t.title=e.button.textContent;let i=document.createElement("div");i.className="mini-panel-content",i.style.display="none",e.builtinButton=t,e.miniContent=i,this.miniPanel.appendChild(i),t.onclick=t=>{t.stopPropagation(),"none"!==i.style.display&&i.children.length>0?this.hide():this.show(e)},this.builtinTabsContainer.appendChild(t),e.builtinButton=t,e.miniContent=i,!e.isVisible&&(t.style.display="none",i.style.display="none",Array.from(this.builtinTabsContainer.querySelectorAll(".builtin-tab-btn")).some(e=>"none"!==e.style.display)||(this.builtinTabsContainer.style.display="none"))}removeTab(e){if(e&&void 0!==this.tabs[e.id]){if(delete this.tabs[e.id],e.isDetached&&e.detachedWindow){e.detachedWindow.panel&&e.detachedWindow.panel.parentNode&&e.detachedWindow.panel.parentNode.removeChild(e.detachedWindow.panel);let t=this.detachedWindows.indexOf(e.detachedWindow);-1!==t&&this.detachedWindows.splice(t,1)}if(e.builtin?(e.builtinButton&&e.builtinButton.parentNode&&e.builtinButton.parentNode.removeChild(e.builtinButton),e.miniContent&&e.miniContent.parentNode&&e.miniContent.parentNode.removeChild(e.miniContent),Array.from(this.builtinTabsContainer.querySelectorAll(".builtin-tab-btn")).some(e=>"none"!==e.style.display)||(this.builtinTabsContainer.style.display="none")):e.button&&e.button.parentNode&&e.button.parentNode.removeChild(e.button),e.content&&e.content.parentNode&&e.content.parentNode.removeChild(e.content),this.activeTabId===e.id){this.activeTabId=null;let e=Object.values(this.tabs).filter(e=>!e.isDetached&&e.isVisible);e.length>0?this.setActiveTab(e[0].id):this.updatePanelSize()}else this.updatePanelSize();e.onVisibilityChange=null,e.profiler=null}}updatePanelSize(){if(Object.values(this.tabs).some(e=>!e.isDetached&&e.isVisible)){if(this.panel.classList.remove("no-tabs"),Object.keys(this.tabs).length>0)if("bottom"===this.position){let e=parseInt(this.panel.style.height);(32===e||38===e)&&(this.panel.style.height=`${this.lastHeightBottom}px`)}else"right"===this.position&&45===parseInt(this.panel.style.width)&&(this.panel.style.width=`${this.lastWidthRight}px`)}else this.panel.classList.add("no-tabs"),this.panel.classList.contains("maximized")&&(this.panel.classList.remove("maximized"),this.domElement.classList.remove("maximized"),this.maximizeBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>'),"bottom"===this.position?this.panel.style.height="32px":"right"===this.position&&(this.panel.style.width="45px");this.dispatchEvent({type:"resize"}),this.checkHeaderScroll()}checkHeaderScroll(){let e=this.panel.querySelector(".profiler-header");e&&(e.scrollWidth>e.clientWidth+1?this.panel.classList.add("has-horizontal-scroll"):this.panel.classList.remove("has-horizontal-scroll"))}setupTabDragAndDrop(e){let t,i;if(e.button.addEventListener("click",()=>{n||this.setActiveTab(e.id)}),!1===e.allowDetach){e.button.style.cursor="default";return}let n=!1,s=!1,r=null,a=a=>{let o=a.clientX,l=a.clientY,d=Math.abs(o-t),h=Math.abs(l-i);!n&&(d>10||h>10)&&(n=!0,e.button.style.cursor="grabbing",e.button.style.opacity="0.5",e.button.style.transform="scale(1.05)",(r=this.createPreviewWindow(e,o,l)).style.opacity="0.8"),n&&r&&(s=!0,a.preventDefault(),r.style.left=`${o-200}px`,r.style.top=`${l-20}px`)},o=()=>{if(n&&s&&r){let t=parseInt(r.style.left)+200,i=parseInt(r.style.top)+20;r.parentNode&&r.parentNode.removeChild(r),this.detachTab(e,t,i)}else s||this.setActiveTab(e.id),r&&r.parentNode&&r.parentNode.removeChild(r);e.button.style.opacity="",e.button.style.transform="",e.button.style.cursor="",n=!1,s=!1,r=null,e.button.removeEventListener("pointermove",a),e.button.removeEventListener("pointerup",o),e.button.removeEventListener("pointercancel",o)};e.button.addEventListener("pointerdown",r=>{(!this.isMobile||"mouse"===r.pointerType)&&(t=r.clientX,i=r.clientY,n=!1,s=!1,e.button.setPointerCapture(r.pointerId),e.button.addEventListener("pointermove",a),e.button.addEventListener("pointerup",o),e.button.addEventListener("pointercancel",o))}),e.button.style.cursor="grab"}createPreviewWindow(e,t,i){let n=document.createElement("div");n.className="detached-tab-panel",n.style.left=`${t-200}px`,n.style.top=`${i-20}px`,n.style.pointerEvents="none",this.maxZIndex++,n.style.setProperty("z-index",this.maxZIndex,"important");let s=document.createElement("div");s.className="detached-tab-header";let r=document.createElement("span");r.textContent=e.button.textContent.replace("⇱","").trim(),s.appendChild(r);let a=document.createElement("div");a.className="detached-header-controls";let o=document.createElement("button");o.className="detached-reattach-btn",o.innerHTML="↩",a.appendChild(o),s.appendChild(a);let l=document.createElement("div");l.className="detached-tab-content";let d=document.createElement("div");return d.className="detached-tab-resizer",n.appendChild(d),n.appendChild(s),n.appendChild(l),this.domElement.appendChild(n),n}detachTab(e,t,i){if(e.isDetached||!1===e.allowDetach)return;let n=Array.from(this.tabsContainer.children).map(e=>Object.keys(this.tabs).find(t=>this.tabs[t].button===e)).filter(e=>void 0!==e),s=n.indexOf(e.id),r=null;if(this.activeTabId===e.id){e.setActive(!1);let t=n.filter(t=>t!==e.id&&!this.tabs[t].isDetached&&this.tabs[t].isVisible);if(t.length>0){for(let e=s-1;e>=0;e--)if(t.includes(n[e])){r=n[e];break}if(!r){for(let e=s+1;e<n.length;e++)if(t.includes(n[e])){r=n[e];break}}r||(r=t[0])}}e.button.parentNode&&e.button.parentNode.removeChild(e.button),e.content.parentNode&&e.content.parentNode.removeChild(e.content);let a=this.createDetachedWindow(e,t,i);this.detachedWindows.push(a),e.isDetached=!0,e.detachedWindow=a,r?this.setActiveTab(r):this.activeTabId===e.id&&(this.activeTabId=null),this.updatePanelSize(),this.saveLayout()}createDetachedWindow(e,t,i){let n=window.innerWidth,s=window.innerHeight,r=t-200,a=i-20;r+400>n&&(r=n-400),r<0&&(r=0),a+300>s&&(a=s-300),a<0&&(a=0);let o=document.createElement("div");o.className="detached-tab-panel",o.style.left=`${r}px`,o.style.top=`${a}px`,e.isVisible||(o.style.display="none");let l=document.createElement("div");l.className="detached-tab-header";let d=document.createElement("span");d.textContent=e.button.textContent.replace("⇱","").trim(),l.appendChild(d);let h=document.createElement("div");h.className="detached-header-controls";let p=document.createElement("button");p.className="detached-reattach-btn",p.innerHTML="↩",p.title="Reattach to main panel",p.onclick=()=>this.reattachTab(e),h.appendChild(p),l.appendChild(h);let c=document.createElement("div");c.className="detached-tab-content",c.appendChild(e.content),e.content.style.display="block",e.content.classList.add("active");let m=document.createElement("div");m.className="detached-tab-resizer-top";let u=document.createElement("div");u.className="detached-tab-resizer-right";let g=document.createElement("div");g.className="detached-tab-resizer-bottom";let b=document.createElement("div");b.className="detached-tab-resizer-left";let f=document.createElement("div");return f.className="detached-tab-resizer",o.appendChild(m),o.appendChild(u),o.appendChild(g),o.appendChild(b),o.appendChild(f),o.appendChild(l),o.appendChild(c),this.domElement.appendChild(o),this.setupDetachedWindowDrag(o,l,e),this.setupDetachedWindowResize(o,m,u,g,b,f),o.style.setProperty("z-index",this.maxZIndex,"important"),{panel:o,tab:e}}bringWindowToFront(e){this.maxZIndex++,e.style.setProperty("z-index",this.maxZIndex,"important")}setupDetachedWindowDrag(e,t,i){let n,s,r,a,o=!1;e.addEventListener("pointerdown",()=>{this.bringWindowToFront(e)});let l=i=>{if(i.target.classList.contains("detached-reattach-btn"))return;this.bringWindowToFront(e),o=!0,t.style.cursor="grabbing",t.setPointerCapture(i.pointerId),n=i.clientX,s=i.clientY;let l=e.getBoundingClientRect();r=l.left,a=l.top},d=t=>{if(!o)return;t.preventDefault();let i=t.clientX,l=t.clientY,d=r+(i-n),h=a+(l-s),p=window.innerWidth,c=window.innerHeight,m=e.offsetWidth,u=e.offsetHeight,g=m/2,b=u/2;d+m>p+g&&(d=p+g-m),d<-g&&(d=-g),h+u>c+b&&(h=c+b-u),h<-b&&(h=-b),e.style.left=`${d}px`,e.style.top=`${h}px`;let f=this.panel.getBoundingClientRect();i>=f.left&&i<=f.right&&l>=f.top&&l<=f.bottom?(e.style.opacity="0.5",this.panel.style.outline="2px solid var(--accent-color)"):(e.style.opacity="",this.panel.style.outline="")},h=n=>{if(!o)return;o=!1,t.style.cursor="",e.style.opacity="",this.panel.style.outline="";let s=n.clientX,r=n.clientY;if(void 0!==s&&void 0!==r){let e=this.panel.getBoundingClientRect();s>=e.left&&s<=e.right&&r>=e.top&&r<=e.bottom&&i?this.reattachTab(i):this.saveLayout()}t.removeEventListener("pointermove",d),t.removeEventListener("pointerup",h),t.removeEventListener("pointercancel",h)};t.addEventListener("pointerdown",e=>{l(e),t.addEventListener("pointermove",d),t.addEventListener("pointerup",h),t.addEventListener("pointercancel",h)}),t.style.cursor="grab"}setupDetachedWindowResize(e,t,i,n,s,r){let a=(t,i)=>{let n,s,r,a,o,l,d=!1,h=i=>{i.preventDefault(),i.stopPropagation(),d=!0,this.bringWindowToFront(e),t.setPointerCapture(i.pointerId),n=i.clientX,s=i.clientY,r=e.offsetWidth,a=e.offsetHeight,o=e.offsetLeft,l=e.offsetTop},p=t=>{if(!d)return;t.preventDefault();let h=t.clientX,p=t.clientY,c=h-n,m=p-s,u=window.innerWidth,g=window.innerHeight;if("right"===i||"corner"===i){let t=r+c,i=u-o;t>=250&&t<=i&&(e.style.width=`${t}px`)}if("bottom"===i||"corner"===i){let t=a+m,i=g-l;t>=150&&t<=i&&(e.style.height=`${t}px`)}if("left"===i){let t=r-c,i=o+r-250;if(t>=250){let n=o+c;n>=0&&n<=i&&(e.style.width=`${t}px`,e.style.left=`${n}px`)}}if("top"===i){let t=a-m,i=l+a-150;if(t>=150){let n=l+m;n>=0&&n<=i&&(e.style.height=`${t}px`,e.style.top=`${n}px`)}}this.dispatchEvent({type:"resize"})},c=()=>{d=!1,t.removeEventListener("pointermove",p),t.removeEventListener("pointerup",c),t.removeEventListener("pointercancel",c),this.saveLayout()};t.addEventListener("pointerdown",e=>{h(e),t.addEventListener("pointermove",p),t.addEventListener("pointerup",c),t.addEventListener("pointercancel",c)})};a(t,"top"),a(i,"right"),a(n,"bottom"),a(s,"left"),a(r,"corner")}reattachTab(e){if(!e.isDetached)return;if(e.detachedWindow){let t=this.detachedWindows.indexOf(e.detachedWindow);t>-1&&this.detachedWindows.splice(t,1),e.detachedWindow.panel.parentNode&&e.detachedWindow.panel.parentNode.removeChild(e.detachedWindow.panel),e.detachedWindow=null}e.isDetached=!1;let t=Object.values(this.tabs).filter(e=>void 0!==e.originalIndex&&e.isVisible).sort((e,t)=>e.originalIndex-t.originalIndex),i=Array.from(this.tabsContainer.children),n=0;for(let i of t){if(i.id===e.id)break;!i.isDetached&&!i.builtin&&n++}n>=i.length||0===i.length?this.tabsContainer.appendChild(e.button):this.tabsContainer.insertBefore(e.button,i[n]),this.contentWrapper.appendChild(e.content),this.setActiveTab(e.id),this.updatePanelSize(),this.saveLayout()}setActiveTab(e){if(this.activeTabId&&this.tabs[this.activeTabId]&&!this.tabs[this.activeTabId].isDetached&&this.tabs[this.activeTabId].setActive(!1),this.activeTabId=e,this.tabs[e]){let t=this.tabs[e];t.isVisible||t.show(),t.setActive(!0)}this.saveLayout(),this.checkHeaderScroll()}togglePanel(){this.panel.classList.toggle("visible"),this.toggleButton.classList.toggle("panel-open"),this.miniPanel.classList.toggle("panel-open"),this.panel.classList.contains("visible")&&this.activeTabId&&this.tabs[this.activeTabId]&&this.tabs[this.activeTabId].setActive(!0),this.updateWidgetPosition(),this.dispatchEvent({type:"resize"}),this.saveLayout()}togglePosition(){let e="bottom"===this.position?"right":"bottom";this.setPosition(e)}setPosition(e){if(this.position===e)return;this.panel.style.transition="none";let t=this.panel.classList.contains("maximized");"right"===e?(this.position="right",this.floatingBtn.classList.add("active"),this.floatingBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><path d="M3 15h18"></path></svg>',this.floatingBtn.title="Switch to Bottom",this.panel.classList.remove("position-bottom"),this.panel.classList.add("position-right"),this.panel.style.bottom="",this.panel.style.top="0",this.panel.style.right="0",this.panel.style.left="",t?this.panel.style.width="100%":this.panel.style.width=`${this.lastWidthRight}px`,this.panel.style.height="100%"):(this.position="bottom",this.floatingBtn.classList.remove("active"),this.floatingBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line></svg>',this.floatingBtn.title="Switch to Right Side",this.panel.classList.remove("position-right"),this.panel.classList.add("position-bottom"),this.panel.style.top="",this.panel.style.right="",this.panel.style.bottom="0",this.panel.style.left="0",t?(this.panel.style.width="100%",this.panel.style.height="100%"):(this.panel.style.width="100%",this.panel.style.height=`${this.lastHeightBottom}px`)),this.updateWidgetPosition(),setTimeout(()=>{this.panel.style.transition=""},50),this.updatePanelSize(),this.saveLayout()}saveLayout(){if(this.isLoadingLayout)return;let e={position:this.position,lastHeightBottom:this.lastHeightBottom,lastWidthRight:this.lastWidthRight,activeTabId:this.activeTabId,detachedTabs:[],isVisible:this.panel.classList.contains("visible")};this.detachedWindows.forEach(t=>{let i=t.tab,n=t.panel,s=parseFloat(n.style.left)||n.offsetLeft||0,r=parseFloat(n.style.top)||n.offsetTop||0,a=n.offsetWidth,o=n.offsetHeight;e.detachedTabs.push({tabId:i.id,originalIndex:void 0!==i.originalIndex?i.originalIndex:0,left:s,top:r,width:a,height:o})});try{u("layout",e)}catch(e){console.warn("Failed to save profiler layout:",e)}}loadLayout(){this.isLoadingLayout=!0;try{let e=m("layout");if(0===Object.keys(e).length)return;if(e.detachedTabs&&e.detachedTabs.length>0){let t=window.innerWidth,i=window.innerHeight;e.detachedTabs=e.detachedTabs.map(e=>{let{left:n,top:s,width:r,height:a}=e;r>t&&(r=t-100),a>i&&(a=i-100);let o=r/2,l=a/2;return n+r>t+o&&(n=t+o-r),n<-o&&(n=-o),s+a>i+l&&(s=i+l-a),s<-l&&(s=-l),{...e,left:n,top:s,width:r,height:a}})}e.position&&(this.position=e.position),e.lastHeightBottom&&(this.lastHeightBottom=e.lastHeightBottom),e.lastWidthRight&&(this.lastWidthRight=e.lastWidthRight);let t=window.innerWidth,i=window.innerHeight;this.lastHeightBottom>i-50&&(this.lastHeightBottom=i-50),this.lastWidthRight>t-50&&(this.lastWidthRight=t-50),"right"===this.position?(this.floatingBtn.classList.add("active"),this.floatingBtn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><path d="M3 15h18"></path></svg>',this.floatingBtn.title="Switch to Bottom",this.panel.classList.remove("position-bottom"),this.panel.classList.add("position-right"),this.toggleButton.classList.add("position-right"),this.miniPanel.classList.add("position-right"),this.panel.style.bottom="",this.panel.style.top="0",this.panel.style.right="0",this.panel.style.left="",this.panel.style.width=`${this.lastWidthRight}px`,this.panel.style.height="100%"):this.panel.style.height=`${this.lastHeightBottom}px`,e.isVisible&&(this.panel.classList.add("visible"),this.toggleButton.classList.add("panel-open")),e.activeTabId&&this.setActiveTab(e.activeTabId),e.detachedTabs&&e.detachedTabs.length>0&&(this.pendingDetachedTabs=e.detachedTabs,this.restoreDetachedTabs()),this.updatePanelSize(),this.updateWidgetPosition(),this.panel.classList.contains("visible")&&this.miniPanel.classList.add("panel-open")}catch(e){console.warn("Failed to load profiler layout:",e)}finally{this.isLoadingLayout=!1}}restoreDetachedTabs(){if(this.pendingDetachedTabs&&0!==this.pendingDetachedTabs.length){if(this.pendingDetachedTabs.forEach(e=>{let t=this.tabs[e.tabId];if(!t||t.isDetached)return;void 0!==e.originalIndex&&(t.originalIndex=e.originalIndex),t.button.parentNode&&t.button.parentNode.removeChild(t.button),t.content.parentNode&&t.content.parentNode.removeChild(t.content);let i=this.createDetachedWindow(t,0,0);i.panel.style.left=`${e.left}px`,i.panel.style.top=`${e.top}px`,i.panel.style.width=`${e.width}px`,i.panel.style.height=`${e.height}px`,this.constrainWindowToBounds(i.panel),this.detachedWindows.push(i),t.isDetached=!0,t.detachedWindow=i}),this.pendingDetachedTabs=null,this.detachedWindows.forEach(e=>{let t=parseInt(getComputedStyle(e.panel).zIndex)||0;t>this.maxZIndex&&(this.maxZIndex=t)}),!this.activeTabId||!this.tabs[this.activeTabId]||this.tabs[this.activeTabId].isDetached||!this.tabs[this.activeTabId].isVisible){let e=Object.keys(this.tabs).filter(e=>!this.tabs[e].isDetached&&this.tabs[e].isVisible);if(e.length>0){let t=Array.from(this.tabsContainer.children).map(e=>Object.keys(this.tabs).find(t=>this.tabs[t].button===e)).filter(e=>void 0!==e&&!this.tabs[e].isDetached&&this.tabs[e].isVisible);this.setActiveTab(t[0]||e[0])}else this.activeTabId=null}this.updatePanelSize()}}setHorizontalAlign(e){return this.horizontalAlign=e,this.updateWidgetPosition(),this}setVerticalAlign(e){return this.verticalAlign=e,this.updateWidgetPosition(),this}updateWidgetPosition(){let e=this.panel.classList.contains("visible"),t=this.panel.classList.contains("maximized"),i="right"===this.position,n=this.horizontalAlign,s=this.verticalAlign;e&&(i?"right"===this.horizontalAlign&&(n="left"):t?s="top"===this.verticalAlign?"bottom":"top":"bottom"===this.verticalAlign&&(s="top")),"left"===n?(this.toggleButton.classList.add("toggle-left"),this.miniPanel.classList.add("toggle-left")):(this.toggleButton.classList.remove("toggle-left"),this.miniPanel.classList.remove("toggle-left")),"bottom"===s?(this.toggleButton.classList.add("toggle-bottom"),this.miniPanel.classList.add("toggle-bottom")):(this.toggleButton.classList.remove("toggle-bottom"),this.miniPanel.classList.remove("toggle-bottom")),this.notifyLayoutChange()}isVertical(){return"left"===this.position||"right"===this.position||this.panel&&(this.panel.classList.contains("position-left")||this.panel.classList.contains("position-right"))}notifyLayoutChange(){let e=this.isVertical();this.dispatchEvent({type:"orientationchange",position:this.position,isVertical:e}),this.dispatchEvent({type:"layoutchange",position:this.position,isVertical:e})}dispose(){for(let e of Object.values(this.tabs))e.dispose();for(let e of(this.domElement.remove(),this.detachedWindows))e.panel.remove();this.toggleGraph.dispose()}}var b=i;class f extends b.q7{constructor(e,t={}){super(),this.id=e.toLowerCase().replace(/\s+/g,"-"),this.button=document.createElement("button"),this.button.className="tab-btn",this.button.textContent=e,this.content=document.createElement("div"),this.content.className="profiler-content",this.content.classList.add(`${this.id}-content`),this._isActive=!1,this.isVisible=!0,this.isDetached=!1,this.detachedWindow=null,this.allowDetach=void 0===t.allowDetach||t.allowDetach,this.builtin=void 0!==t.builtin&&t.builtin,this.icon=t.icon||null,this.builtinButton=null,this.miniContent=null,this.profiler=null,this.onVisibilityChange=null}get inspector(){return this.profiler.inspector}get isActive(){return!!this.isDetached&&!!this.isVisible||!!(this.profiler&&this.profiler.panel.classList.contains("visible"))&&this._isActive}set isActive(e){this._isActive=e}init(){}update(){}setActive(e){this.button.classList.toggle("active",e),this.content.classList.toggle("active",e),this.isActive=e}show(){this.content.style.display="",this.button.style.display="",this.isVisible=!0,this.isDetached&&this.detachedWindow&&(this.detachedWindow.panel.style.display=""),this.onVisibilityChange&&this.onVisibilityChange(),this.showBuiltin()}hide(){this.content.style.display="none",this.button.style.display="none",this.isVisible=!1,this.isDetached&&this.detachedWindow&&(this.detachedWindow.panel.style.display="none"),this.onVisibilityChange&&this.onVisibilityChange(),this.hideBuiltin()}showBuiltin(){if(this.builtin&&(this.profiler&&this.profiler.builtinTabsContainer&&(this.profiler.builtinTabsContainer.style.display=""),this.builtinButton&&(this.builtinButton.style.display=""),this.miniContent&&this.profiler)){if(this.profiler.miniPanel.querySelectorAll(".mini-panel-content").forEach(e=>{e.style.display="none"}),this.profiler.builtinTabsContainer.querySelectorAll(".builtin-tab-btn").forEach(e=>{e.classList.remove("active")}),this.builtinButton&&this.builtinButton.classList.add("active"),!this.miniContent.firstChild)for(;this.content.firstChild;)this.miniContent.appendChild(this.content.firstChild);this.miniContent.style.display="block",this.profiler.miniPanel.classList.add("visible")}}hideBuiltin(){if(this.builtin){if(this.builtinButton&&(this.builtinButton.style.display="none"),this.miniContent&&(this.miniContent.style.display="none",this.miniContent.firstChild))for(;this.miniContent.firstChild;)this.content.appendChild(this.miniContent.firstChild);this.builtinButton&&this.builtinButton.classList.remove("active"),this.profiler&&(Array.from(this.profiler.miniPanel.querySelectorAll(".mini-panel-content")).some(e=>"none"!==e.style.display)||this.profiler.miniPanel.classList.remove("visible"),Array.from(this.profiler.builtinTabsContainer.querySelectorAll(".builtin-tab-btn")).some(e=>"none"!==e.style.display)||(this.profiler.builtinTabsContainer.style.display="none"))}}dispose(){}}class v{constructor(...e){this.headers=e,this.children=[],this.domElement=document.createElement("div"),this.domElement.className="list-container",this.domElement.style.padding="5px 10px 10px 10px",this.id=`list-${Math.random().toString(36).slice(2,11)}`,this.domElement.dataset.listId=this.id;let t=document.createElement("div");t.className="list-header",this.headers.forEach(e=>{let i=document.createElement("div");i.className="list-header-cell",i.textContent=e,t.appendChild(i)}),this.domElement.appendChild(t)}setGridStyle(e){this.domElement.style.setProperty("--list-grid-template",e)}setViewMode(e){"grid"===e?this.domElement.classList.add("grid-mode"):this.domElement.classList.remove("grid-mode")}add(e){null!==e.parent&&e.parent.remove(e),e.domElement.classList.add("header-wrapper","section-start"),e.parent=this,this.children.push(e),this.domElement.appendChild(e.domElement)}remove(e){let t=this.children.indexOf(e);return -1!==t&&(this.children.splice(t,1),this.domElement.removeChild(e.domElement),e.parent=null),this}}class x{constructor(...e){this.children=[],this.isOpen=!0,this.isCollapsible=!1,this.childrenContainer=null,this.parent=null,this.domElement=document.createElement("div"),this.domElement.className="list-item-wrapper",this.itemRow=document.createElement("div"),this.itemRow.className="list-item-row",this.userData={},this.data=[],e.forEach((e,t)=>{let i=document.createElement("div");i.className="list-item-cell",this.itemRow.appendChild(i),this.setValue(t,e)}),this.domElement.appendChild(this.itemRow),this.onItemClick=this.onItemClick.bind(this)}onItemClick(e){e.target.closest("button, a, input, label")||this.toggle()}add(e,t=this.children.length){return null!==e.parent&&e.parent.remove(e),e.parent=this,this.children.splice(t,0,e),this.itemRow.classList.add("collapsible"),this.childrenContainer||(this.childrenContainer=document.createElement("div"),this.childrenContainer.className="list-children-container",this.childrenContainer.classList.toggle("closed",!this.isOpen),this.domElement.appendChild(this.childrenContainer),this.itemRow.addEventListener("click",this.onItemClick)),this.childrenContainer.insertBefore(e.domElement,this.childrenContainer.children[t]||null),this.updateToggler(),this}remove(e){let t=this.children.indexOf(e);return -1!==t&&(this.children.splice(t,1),this.childrenContainer.removeChild(e.domElement),e.parent=null,0===this.children.length&&(this.itemRow.classList.remove("collapsible"),this.itemRow.removeEventListener("click",this.onItemClick),this.childrenContainer.remove(),this.childrenContainer=null),this.updateToggler()),this}updateToggler(){let e=this.itemRow.querySelector(".list-item-cell:first-child"),t=this.itemRow.querySelector(".item-toggler");this.children.length>0||this.isCollapsible?(t||((t=document.createElement("span")).className="item-toggler",e.prepend(t)),this.isOpen&&this.itemRow.classList.add("open")):t&&t.remove()}setCollapsible(e){return this.isCollapsible=e,e?(this.itemRow.classList.add("collapsible"),this.childrenContainer||(this.childrenContainer=document.createElement("div"),this.childrenContainer.className="list-children-container",this.childrenContainer.classList.toggle("closed",!this.isOpen),this.domElement.appendChild(this.childrenContainer),this.itemRow.addEventListener("click",this.onItemClick))):this.itemRow.classList.remove("collapsible"),this.updateToggler(),this}toggle(){return this.isOpen=!this.isOpen,this.itemRow.classList.toggle("open",this.isOpen),this.childrenContainer&&this.childrenContainer.classList.toggle("closed",!this.isOpen),this}close(){return this.isOpen&&this.toggle(),this}show(){return this.domElement.style.display="",this}hide(){return this.domElement.style.display="none",this}setValue(e,t){this.data[e]=t;let i=this.itemRow.children[e];if(i){let e=i.querySelector(".item-toggler");i.innerHTML="",e&&i.appendChild(e),t instanceof HTMLElement?i.appendChild(t):i.append(String(t))}return this}getValue(e){return this.data[e]}}function y(){let e=document.createElement("span");return e.className="value",e}function w(e,t){e&&e.textContent!==t&&(e.textContent=t)}function C(e,t=2){if(0===e)return"0 Bytes";let i=Math.floor(Math.log(e)/Math.log(1024));return parseFloat((e/Math.pow(1024,i)).toFixed(t<0?0:t))+" "+["Bytes","KB","MB","GB","TB","PB","EB","ZB","YB"][i]}function k(e,t){let i=e.querySelector(".info-icon");if(i){let e=i.cloneNode(!0);i.replaceWith(e),i=e}else(i=document.createElement("span")).className="info-icon",i.textContent="i",e.appendChild(i);let n=()=>{let e=i.closest(".three-inspector")||document.body,n=e.querySelector(".three-inspector-info-tooltip");n||((n=document.createElement("div")).className="info-tooltip three-inspector-info-tooltip",e.appendChild(n));let s=t.trim().replace(/### (.*?)(?:\r?\n|$)/g,"<h3>$1</h3>").replace(/\*\*(.*?)\*\*/g,"<strong>$1</strong>").replace(/\n/g,"<br/>");n.innerHTML=s;let r=i.getBoundingClientRect(),a=n.getBoundingClientRect().width/2,o=Math.max(8+a,Math.min(window.innerWidth-8-a,r.left+r.width/2));n.style.left=o+"px",n.style.top=r.top-8+"px",n.style.opacity="1",n.style.visibility="visible"},s=()=>{let e=(i.closest(".three-inspector")||document.body).querySelector(".three-inspector-info-tooltip");e&&(e.style.opacity="0",e.style.visibility="hidden")},r=!1,a=e=>{i.contains(e.target)||(r=!1,i.classList.remove("active"),s(),document.removeEventListener("pointerdown",a))};return i.addEventListener("pointerenter",()=>{n()}),i.addEventListener("pointerleave",()=>{r||s()}),i.addEventListener("click",e=>{e.stopPropagation(),(r=!r)?(i.classList.add("active"),n(),document.addEventListener("pointerdown",a)):(i.classList.remove("active"),s(),document.removeEventListener("pointerdown",a))}),i}class E extends f{constructor(e={}){super("Performance",e);let t=new v("Name","CPU","GPU","Total");t.setGridStyle("minmax(200px, 2fr) 80px 80px 80px"),t.domElement.style.minWidth="600px";let i=document.createElement("div");i.className="list-scroll-wrapper",i.appendChild(t.domElement),this.content.appendChild(i);let n=document.createElement("div");n.className="graph-container";let s=new p;s.addLine("fps","var( --color-fps )"),s.addLine("cpu","var( --color-yellow )"),s.addLine("gpu","var( --color-green )"),n.append(s.domElement),this.graphFpsCounter=y();let r=new x("Graph Stats",y(),y(),this.graphFpsCounter);t.add(r);let a=new x(n);a.itemRow.childNodes[0].style.gridColumn="1 / -1",r.add(a);let o=new x("Frame Stats",y(),y(),y());t.add(o);let l=new x("Miscellaneous & Idle",y(),y(),y());l.domElement.firstChild.style.backgroundColor="#00ff0b1a",l.domElement.firstChild.classList.add("no-hover"),o.add(l),this.notInUse=new Map,this.frameStats=o,this.graphStats=r,this.graph=s,this.miscellaneous=l,this.currentRender=null,this.currentItem=null,this.frameItems=new Map}resolveStats(e,t,i=1/0){let n=e.getStatsData(t.cid),s=n.item;if(void 0===s)s=new x(y(),y(),y(),y()),t.name?!0===t.isComputeStats&&(t.name=`${t.name} [ Compute ]`):t.name=`Unnamed ${t.cid}`,s.userData.name=t.name,this.currentItem.add(s),n.item=s;else{s.userData.name=t.name,this.notInUse.has(t.cid)&&(s.domElement.firstElementChild.classList.remove("alert"),this.notInUse.delete(t.cid));let e=t.parent.children.indexOf(t);(null===s.parent||s.parent.children.indexOf(s)!==e)&&this.currentItem.add(s,e)}let r=s.userData.name;t.isComputeStats&&(r+=" [ Compute ]");let a=!0===t.gpuNotAvailable?0:Math.min(n.gpu,i),o=n.cpu+a;w(s.data[0],r),w(s.data[1],n.cpu.toFixed(2)),w(s.data[2],!0===t.gpuNotAvailable?"-":a.toFixed(2)),w(s.data[3],o.toFixed(2));let l=this.currentItem;this.currentItem=s;let d=!0===t.gpuNotAvailable?i:a;for(let i of t.children)this.resolveStats(e,i,d);this.currentItem=l,this.frameItems.set(t.cid,s)}updateGraph(e,t){let i=e.fps;if(this.graph.addPoint("fps",i),t){let e=Math.min((t.cpu||0)*i/1e3,1)*i,n=Math.min((t.gpu||0)*i/1e3,1)*i;this.graph.addPoint("cpu",e),this.graph.addPoint("gpu",n)}this.graph.update()}addNotInUse(e,t){t.domElement.firstElementChild.classList.add("alert"),this.notInUse.set(e,{item:t,time:performance.now()}),this.updateNotInUse(e)}updateNotInUse(e){let{item:t,time:i}=this.notInUse.get(e),n=5-Math.floor((performance.now()-i)/1e3);if(n>=0){let e="*".repeat(Math.max(0,n));w(t.domElement.querySelector(".list-item-cell .value"),t.userData.name+" (not in use) "+e)}else t.domElement.firstElementChild.classList.remove("alert"),t.parent.remove(t),this.notInUse.delete(e)}updateText(e,t){let i=new Map(this.frameItems);this.frameItems.clear();let n=e.getRenderer().backend.hasTimestamp,s=n?Math.min(t.gpu,t.deltaTime):0,r=t.cpu+s;for(let i of(this.currentItem=this.frameStats,t.children))this.resolveStats(e,i,s);for(let[e,t]of i)this.frameItems.has(e)||(this.addNotInUse(e,t),i.delete(e));for(let e of this.notInUse.keys())this.updateNotInUse(e);w(this.graphFpsCounter,e.fps.toFixed()+" FPS"),w(this.frameStats.data[1],t.cpu.toFixed(2)),w(this.frameStats.data[2],n?s.toFixed(2):"-"),w(this.frameStats.data[3],r.toFixed(2)),w(this.miscellaneous.data[1],t.miscellaneous.toFixed(2)),w(this.miscellaneous.data[2],"-"),w(this.miscellaneous.data[3],t.miscellaneous.toFixed(2)),this.currentItem=null}}class L extends f{constructor(e={}){super("Memory",e);let t=new v("Name","Count","Size");t.setGridStyle("minmax(200px, 2fr) 60px 100px"),t.domElement.style.minWidth="300px";let i=document.createElement("div");i.className="list-scroll-wrapper",i.appendChild(t.domElement),this.content.appendChild(i);let n=document.createElement("div");n.className="graph-container";let s=new p;s.addLine("total","var( --color-yellow )"),n.append(s.domElement);let r=new x("Graph Stats","","");t.add(r);let a=new x(n);a.itemRow.childNodes[0].style.gridColumn="1 / -1",r.add(a),this.memoryStats=new x("Renderer Info","",y()),this.memoryStats.domElement.firstChild.classList.add("no-hover"),t.add(this.memoryStats),this.attributes=new x("Attributes",y(),y()),this.memoryStats.add(this.attributes),this.geometries=new x("Geometries",y(),"N/A"),this.memoryStats.add(this.geometries),this.indexAttributes=new x("Index Attributes",y(),y()),this.memoryStats.add(this.indexAttributes),this.indirectStorageAttributes=new x("Indirect Storage Attributes",y(),y()),this.memoryStats.add(this.indirectStorageAttributes),this.programs=new x("Programs",y(),y()),this.memoryStats.add(this.programs),this.readbackBuffers=new x("Readback Buffers",y(),y()),this.memoryStats.add(this.readbackBuffers),this.renderTargets=new x("Render Targets",y(),"N/A"),this.memoryStats.add(this.renderTargets),this.storageAttributes=new x("Storage Attributes",y(),y()),this.memoryStats.add(this.storageAttributes),this.textures=new x("Textures",y(),y()),this.memoryStats.add(this.textures),this.uniformBuffers=new x("Uniform Buffers",y(),y()),this.memoryStats.add(this.uniformBuffers),this.graph=s}updateGraph(e){let t=e.getRenderer().info.memory;this.graph.addPoint("total",t.total),0===this.graph.limit&&(this.graph.limit=1),this.graph.update()}updateText(e){let t=e.getRenderer().info.memory;w(this.memoryStats.data[2],C(t.total)),w(this.attributes.data[1],t.attributes.toString()),w(this.attributes.data[2],C(t.attributesSize)),w(this.geometries.data[1],t.geometries.toString()),w(this.indexAttributes.data[1],t.indexAttributes.toString()),w(this.indexAttributes.data[2],C(t.indexAttributesSize)),w(this.indirectStorageAttributes.data[1],t.indirectStorageAttributes.toString()),w(this.indirectStorageAttributes.data[2],C(t.indirectStorageAttributesSize)),w(this.programs.data[1],t.programs.toString()),w(this.programs.data[2],C(t.programsSize)),w(this.readbackBuffers.data[1],t.readbackBuffers.toString()),w(this.readbackBuffers.data[2],C(t.readbackBuffersSize)),w(this.renderTargets.data[1],t.renderTargets.toString()),w(this.storageAttributes.data[1],t.storageAttributes.toString()),w(this.storageAttributes.data[2],C(t.storageAttributesSize)),w(this.textures.data[1],t.textures.toString()),w(this.textures.data[2],C(t.texturesSize)),w(this.uniformBuffers.data[1],t.uniformBuffers.toString()),w(this.uniformBuffers.data[2],C(t.uniformBuffersSize))}}class T extends f{constructor(e={}){super("Console",e),this.filters={info:!0,warn:!0,error:!0},this.filterText="",this.unreadErrors=0,this.unreadWarns=0,this.tabBadgeContainer=document.createElement("span"),this.tabBadgeContainer.className="tab-badge-container",this.tabErrorBadge=document.createElement("span"),this.tabErrorBadge.className="tab-badge error",this.tabErrorBadge.style.display="none",this.tabWarnBadge=document.createElement("span"),this.tabWarnBadge.className="tab-badge warn",this.tabWarnBadge.style.display="none",this.tabBadgeContainer.appendChild(this.tabErrorBadge),this.tabBadgeContainer.appendChild(this.tabWarnBadge),this.button.appendChild(this.tabBadgeContainer),this.buildHeader(),this.logContainer=document.createElement("div"),this.logContainer.classList.add("console-log"),this.content.appendChild(this.logContainer),this.lastMessage=null}buildHeader(){let e=document.createElement("div");e.className="toolbar";let t=document.createElement("input");t.type="text",t.className="console-filter-input",t.placeholder="Filter...",t.addEventListener("input",e=>{this.filterText=e.target.value.toLowerCase(),this.applyFilters()});let i=document.createElement("button");i.className="console-copy-button",i.title="Copy all",i.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',i.addEventListener("click",()=>this.copyAll(i));let n=document.createElement("div");n.className="console-buttons-group",Object.keys(this.filters).forEach(e=>{let t=document.createElement("label");t.className="custom-checkbox",t.style.color=`var(--${"info"===e?"text-primary":"color-"+("warn"===e?"yellow":"red")})`;let i=document.createElement("input");i.type="checkbox",i.checked=this.filters[e],i.dataset.type=e;let s=document.createElement("span");s.className="checkmark";let r=document.createElement("span");r.className="checkbox-text",r.textContent=e.charAt(0).toUpperCase()+e.slice(1),t.appendChild(i),t.appendChild(s),t.appendChild(r),n.appendChild(t)}),n.addEventListener("change",e=>{let t=e.target.dataset.type;t in this.filters&&(this.filters[t]=e.target.checked,this.applyFilters())}),n.appendChild(i),e.appendChild(t),e.appendChild(n),this.content.appendChild(e)}applyFilters(){this.logContainer.querySelectorAll(".log-message").forEach(e=>{let t=e.dataset.type,i=e.dataset.rawText.toLowerCase(),n=this.filters[t],s=i.includes(this.filterText);e.classList.toggle("hidden",!(n&&s))})}copyAll(e){let t,i=this.logContainer.ownerDocument.defaultView.getSelection(),n=i.toString();t=n&&this.logContainer.contains(i.anchorNode)?n:Array.from(this.logContainer.querySelectorAll(".log-message:not(.hidden)")).map(e=>e.dataset.rawText).join("\n"),navigator.clipboard.writeText(t),e.classList.add("copied"),setTimeout(()=>e.classList.remove("copied"),350)}_getIcon(e,t){let i;return"tip"===t?i="💭":"tsl"===t?i="✨":"webgpurenderer"===t?i="🎨":"warn"===e?i="⚠️":"error"===e?i="🔴":"info"===e&&(i="ℹ️"),i}_formatMessage(e,t){let i=document.createDocumentFragment(),n=t.match(/^([\w\.]+:\s)/),s=t;if(n){let e=n[0],r=e.slice(0,-2).split("."),a=(r.length>1?r[r.length-1]:r[0])+":",o=document.createElement("span");o.className="log-prefix",o.textContent=a,i.appendChild(o),s=t.substring(e.length)}let r=s.split(/(".*?"|'.*?'|`.*?`)/g).map(e=>e.trim()).filter(Boolean);return r.forEach((e,t)=>{if(/^("|'|`)/.test(e)){let t=document.createElement("span");t.className="log-code",t.textContent=e.slice(1,-1),i.appendChild(t)}else t>0&&(e=" "+e),t<r.length-1&&(e+=" "),i.appendChild(document.createTextNode(e))}),i}setActive(e){super.setActive(e),e&&this.clearUnread()}clearUnread(){this.unreadErrors=0,this.unreadWarns=0,this.updateBadges()}updateBadges(){if(!this.profiler)return;let e=this.profiler.toggleButton.querySelector(".console-badge.error"),t=this.profiler.toggleButton.querySelector(".console-badge.warn");e&&(this.unreadErrors>0?(e.textContent=this.unreadErrors>99?"+99":this.unreadErrors,e.style.display=""):e.style.display="none"),t&&(this.unreadWarns>0?(t.textContent=this.unreadWarns>99?"+99":this.unreadWarns,t.style.display=""):t.style.display="none"),this.tabErrorBadge&&(this.unreadErrors>0?(this.tabErrorBadge.textContent=this.unreadErrors>99?"+99":this.unreadErrors,this.tabErrorBadge.style.display=""):this.tabErrorBadge.style.display="none"),this.tabWarnBadge&&(this.unreadWarns>0?(this.tabWarnBadge.textContent=this.unreadWarns>99?"+99":this.unreadWarns,this.tabWarnBadge.style.display=""):this.tabWarnBadge.style.display="none")}addMessage(e,t){if(this.lastMessage&&this.lastMessage.type===e&&this.lastMessage.text===t)this.lastMessage.count++,this.lastMessage.countBadge.textContent=this.lastMessage.count,this.lastMessage.countBadge.style.display="";else{let i=document.createElement("div");i.className=`log-message ${e}`,i.dataset.type=e,i.dataset.rawText=t;let n=document.createElement("span");n.className="log-count-badge",n.style.display="none",i.appendChild(n);let s=null,r=t.match(/^([\w\.]+:\s)/);if(r){let t=r[0].slice(0,-2).split("."),i=(t.length>1?t[t.length-1]:t[0])+":";s=this._getIcon(e,i.split(":")[0].toLowerCase())}if(s){let e=document.createElement("span");e.className="log-icon",e.textContent=s,i.appendChild(e)}let a=document.createElement("span");a.className="log-body",a.appendChild(this._formatMessage(e,t)),i.appendChild(a);let o=this.filters[e],l=t.toLowerCase().includes(this.filterText);if(i.classList.toggle("hidden",!(o&&l)),this.logContainer.appendChild(i),this.logContainer.children.length>200){let e=this.logContainer.firstChild;this.logContainer.removeChild(e),this.lastMessage&&this.lastMessage.element===e&&(this.lastMessage=null)}this.lastMessage={type:e,text:t,count:1,element:i,countBadge:n}}this.logContainer.scrollTop=this.logContainer.scrollHeight,this.isActive||("error"===e?(this.unreadErrors++,this.updateBadges()):"warn"===e&&(this.unreadWarns++,this.updateBadges()))}}var S=i;class B extends S.q7{constructor(){super(),this.domElement=document.createElement("div"),this.domElement.className="param-control",this._onChangeFunction=null,this._changeTimeout=null,this._debounceTime=0,this.addEventListener("change",e=>{clearTimeout(this._changeTimeout),this._changeTimeout=setTimeout(()=>{this._onChangeFunction&&this._onChangeFunction(e.value)},this._debounceTime)})}setValue(){return this.dispatchChange(),this}getValue(){return null}dispatchChange(){this.dispatchEvent({type:"change",value:this.getValue()})}onChange(e){return this._onChangeFunction=e,this}debounce(e){return this._debounceTime=e,this}show(){return this.dispatchEvent({type:"show"}),this}hide(){return this.dispatchEvent({type:"hide"}),this}}class z extends B{constructor({value:e=0,step:t=.1,min:i=-1/0,max:n=1/0}){super(),this.input=document.createElement("input"),this.input.type="number",this.input.value=e,this.input.step=t,this.input.min=i,this.input.max=n,this.input.addEventListener("change",this._onChangeValue.bind(this)),this.domElement.appendChild(this.input),this.addDragHandler()}_onChangeValue(){let e=parseFloat(this.input.value),t=parseFloat(this.input.min),i=parseFloat(this.input.max);e>i?this.input.value=i:e<t?this.input.value=t:isNaN(e)&&(this.input.value=t),this.dispatchChange()}addDragHandler(){let e,t,i,n=!1,s=!1;this.input.style.touchAction="none",this.input.addEventListener("pointerdown",s=>{n=!0,e=s.clientX,t=s.clientY,i=parseFloat(this.input.value)}),document.addEventListener("pointermove",r=>{if(n&&(Math.abs(r.clientY-t)>2?(n=!1,s=!0,t=r.clientY,this.input.blur(),document.body.style.cursor="ns-resize"):Math.abs(r.clientX-e)>2&&(n=!1)),s){let e=t-r.clientY,n=parseFloat(this.input.step)||1,s=parseFloat(this.input.min),a=parseFloat(this.input.max),o=n;!isNaN(a)&&isFinite(s)&&(o=(a-s)/100);let l=i+e*o;l=Math.max(s,Math.min(l,a));let d=(String(n).split(".")[1]||[]).length;this.input.value=l.toFixed(d),this.input.dispatchEvent(new Event("input")),this.dispatchChange()}}),document.addEventListener("pointerup",()=>{n=!1,s&&(s=!1,document.body.style.cursor="default")})}setValue(e){return this.input.value=e,super.setValue(e)}getValue(){return parseFloat(this.input.value)}}class I extends B{constructor({value:e=!1}){super();let t=document.createElement("label");t.className="custom-checkbox";let i=document.createElement("input");i.type="checkbox",i.checked=e,this.checkbox=i;let n=document.createElement("span");n.className="checkmark",t.appendChild(i),t.appendChild(n),this.domElement.appendChild(t),i.addEventListener("change",()=>{this.dispatchChange()})}setValue(e){return this.checkbox.checked=e,super.setValue(e)}getValue(){return this.checkbox.checked}}class M extends B{constructor({value:e=0,min:t=0,max:i=1,step:n=.01}){super(),this.slider=document.createElement("input"),this.slider.type="range",this.slider.min=t,this.slider.max=i,this.slider.step=n;let s=new z({value:e,min:t,max:i,step:n});this.numberInput=s.input,this.numberInput.style.flexBasis="80px",this.numberInput.style.flexShrink="0",this.slider.value=e,this.domElement.append(this.slider,this.numberInput),this.slider.addEventListener("input",()=>{this.numberInput.value=this.slider.value,this.dispatchChange()}),s.addEventListener("change",()=>{this.slider.value=parseFloat(this.numberInput.value),this.dispatchChange()})}setValue(e){return this.slider.value=e,this.numberInput.value=e,super.setValue(e)}getValue(){return parseFloat(this.slider.value)}step(e){return this.slider.step=e,this.numberInput.step=e,this.slider.value=parseFloat(this.numberInput.value),this}}class R extends B{constructor({options:e=[],value:t=""}){super();let i=document.createElement("select"),n=(e,n)=>{let s=document.createElement("option");return s.value=e,s.textContent=e,n==t&&(s.selected=!0),i.appendChild(s),s};Array.isArray(e)?e.forEach(e=>n(e,e)):Object.entries(e).forEach(([e,t])=>n(e,t)),this.domElement.appendChild(i),i.addEventListener("change",()=>{this.dispatchChange()}),this.options=e,this.select=i}setValue(e){if(Array.isArray(this.options))this.select.value=e;else{let t=Object.entries(this.options).find(([,t])=>t===e);t?this.select.value=t[0]:this.select.value=e}return super.setValue(e)}getValue(){let e=this.options;return Array.isArray(e)?e[this.select.selectedIndex]:e[this.select.value]}}class N extends B{constructor({value:e="#ffffff"}){super();let t=document.createElement("input");t.type="color",t.value=this._getColorHex(e),this.colorInput=t,this._value=e,t.addEventListener("input",()=>{let e=t.value;this._value.isColor?this._value.setHex(parseInt(e.slice(1),16)):this._value=e,this.dispatchChange()}),this.domElement.appendChild(t)}setValue(e){let t=this._getColorHex(e);return this.colorInput.value=t,this._value&&this._value.isColor?this._value.setHex(parseInt(t.slice(1),16)):this._value=e,super.setValue(e)}_getColorHex(e){return e&&e.isColor&&(e=e.getHex()),"number"==typeof e?e="#"+e.toString(16).padStart(6,"0"):"string"==typeof e&&"#"!==e[0]&&(e="#"+e),e}getValue(){let e=this._value;return"string"==typeof e&&(e=parseInt(e.slice(1),16)),e}}class F extends B{constructor({text:e="Button",value:t=()=>{}}){super();let i=document.createElement("button");i.textContent=e,i.onclick=t,this.domElement.appendChild(i)}}class A extends B{constructor({value:e=""}){super();let t=document.createElement("input");t.type="text",t.value=e,this.input=t,t.addEventListener("input",()=>{this.dispatchChange()}),this.domElement.appendChild(t)}setValue(e){return this.input.value=e,super.setValue(e)}getValue(){return this.input.value}}class P{constructor(e,t){this.parameters=e,this.paramList=new x(t),this.paramList.setCollapsible(!0),this.objects=[]}close(){return this.paramList.close(),this}name(e){return this.paramList.setValue(0,e),this}show(){return this.paramList.show(),this}hide(){return this.paramList.hide(),this}add(e,t,...i){let n=typeof e[t],s=null;return"object"==typeof i[0]?s=this.addSelect(e,t,i[0]):"number"===n?s=i.length>=2?this.addSlider(e,t,...i):this.addNumber(e,t,...i):"boolean"===n?s=this.addBoolean(e,t):"string"===n?s=this.addString(e,t):"function"===n&&(s=this.addButton(e,t,...i)),s}_addInfo(e,t){e.info=i=>(k(t,i),e)}_addParameter(e,t,i,n){n.data[0].title=t,i.name=e=>(n.data[0].title=e,n.data[0].childNodes.length>0&&3===n.data[0].firstChild.nodeType?n.data[0].firstChild.textContent=e:n.data[0].insertBefore(document.createTextNode(e),n.data[0].firstChild),i),this._addInfo(i,n.data[0]),i.listen=()=>{let n=()=>{let s=i.getValue(),r=e[t];s!==r&&i.setValue(r),requestAnimationFrame(n)};return requestAnimationFrame(n),i},this._registerParameter(e,t,i,n)}_registerParameter(e,t,i,n){this.objects.push({object:e,key:t,editor:i,subItem:n}),i.addEventListener("show",()=>n.show()),i.addEventListener("hide",()=>n.hide())}addString(e,t){let i=new A({value:e[t]});i.addEventListener("change",({value:i})=>{e[t]=i});let n=y();n.textContent=t;let s=new x(n,i.domElement);return this.paramList.add(s),s.domElement.firstChild.classList.add("actionable"),this._addParameter(e,t,i,s),i}addFolder(e){let t=new P(this.parameters,e);return this.paramList.add(t.paramList),t}addBoolean(e,t){let i=new I({value:e[t]});i.addEventListener("change",({value:i})=>{e[t]=i});let n=y();n.textContent=t;let s=new x(n,i.domElement);this.paramList.add(s);let r=s.domElement.firstChild;return r.classList.add("actionable"),r.addEventListener("click",e=>{if(e.target.closest("label"))return;let t=r.querySelector('input[type="checkbox"]');t&&(t.checked=!t.checked,t.dispatchEvent(new Event("change")))}),this._addParameter(e,t,i,s),i}addSelect(e,t,i){let n=new R({options:i,value:e[t]});n.addEventListener("change",({value:i})=>{e[t]=i});let s=y();s.textContent=t;let r=new x(s,n.domElement);return this.paramList.add(r),r.domElement.firstChild.classList.add("actionable"),this._addParameter(e,t,n,r),n}addColor(e,t){let i=new N({value:e[t]});i.addEventListener("change",({value:i})=>{e[t]=i});let n=y();n.textContent=t;let s=new x(n,i.domElement);return this.paramList.add(s),s.domElement.firstChild.classList.add("actionable"),this._addParameter(e,t,i,s),i}addSlider(e,t,i=0,n=1,s=.01){let r=new M({value:e[t],min:i,max:n,step:s});r.addEventListener("change",({value:i})=>{e[t]=i});let a=y();a.textContent=t;let o=new x(a,r.domElement);return this.paramList.add(o),o.domElement.firstChild.classList.add("actionable"),this._addParameter(e,t,r,o),r}addNumber(e,t,...i){let n=e[t],[s,r]=i,a=new z({value:n,min:s,max:r});a.addEventListener("change",({value:i})=>{e[t]=i});let o=y();o.textContent=t;let l=new x(o,a.domElement);return this.paramList.add(l),l.domElement.firstChild.classList.add("actionable"),this._addParameter(e,t,a,l),a}addButton(e,t){let i=e[t],n=new F({text:t,value:i});n.addEventListener("change",({value:i})=>{e[t]=i});let s=new x(n.domElement);return s.itemRow.childNodes[0].style.gridColumn="1 / -1",this.paramList.add(s),s.domElement.firstChild.classList.add("actionable"),n.name=e=>{let t=n.domElement.childNodes[0];return t.childNodes.length>0&&3===t.firstChild.nodeType?t.firstChild.textContent=e:t.insertBefore(document.createTextNode(e),t.firstChild),n},this._addInfo(n,n.domElement.childNodes[0]),this._registerParameter(e,t,n,s),n}}class W extends f{constructor(e={}){super(e.name||"Parameters",e);let t=new v("Property","Value");t.domElement.classList.add("parameters"),t.setGridStyle("minmax(0, .5fr) minmax(0, 1fr)"),t.domElement.style.minWidth="300px";let i=document.createElement("div");i.className="list-scroll-wrapper",i.appendChild(t.domElement),this.content.appendChild(i),this.paramList=t,this.groups=[]}createGroup(e){let t=new P(this,e);return this.paramList.add(t.paramList),this.groups.push(t),t}}var D={get url(){return e.F("node_modules/three/examples/jsm/inspector/tabs/Settings.js")},env:{DEV:!1,PROD:!0,MODE:"production",BASE_URL:"/detour/openlap/",SSR:!1}};let V=[{name:"Color Grading",url:"../extensions/color-grading/ColorGrading.js"},{name:"TSL Graph",url:"../extensions/tsl-graph/TSLGraphEditor.js"}],H=n.MV.prototype.init;function O(e){e?n.MV.prototype.init=async function(){if(!0!==this.backend.isWebGLBackend){let e=this.backend.parameters;this.backend=new n.UM(e)}return H.call(this)}:n.MV.prototype.init=H}let _=null;function j(){if(null!==_)return _;let e=m("settings");return(_={forceWebGL:void 0!==e.forceWebGL&&e.forceWebGL,captureStackTrace:void 0!==e.captureStackTrace&&e.captureStackTrace,activeExtensions:void 0!==e.activeExtensions?e.activeExtensions:{},storage:void 0!==e.storage?e.storage:"url"}).forceWebGL&&O(!0),_.captureStackTrace&&(t.Node.captureStackTrace=!0),_}function U(){u("settings",{forceWebGL:_.forceWebGL,captureStackTrace:_.captureStackTrace,activeExtensions:_.activeExtensions,storage:_.storage})}j();class $ extends W{constructor(){super({name:"Settings"}),this.extensions={};let e=j(),i=this.createGroup("Renderer");i.add(e,"forceWebGL").name("Force WebGL").onChange(e=>{O(e),U(),location.reload()}),i.add(e,"captureStackTrace").name("Capture Stack Trace").onChange(e=>{t.Node.captureStackTrace=e,U(),location.reload()}),this.createGroup("Render Modes").add({overdraw:!1},"overdraw").name("Overdraw").onChange(e=>{this.inspector.overdraw=e}).info("Shows how many times each pixel is shaded.")}init(){let e=this.createGroup("Extensions"),t=this.createGroup("Storage"),i=j();t.add(i,"storage",{"URL Session":"url","Keep across Origin":"origin"}).name("Save Settings").onChange(()=>{U()}).info(`
Defines how the **Inspector** preferences and states are stored in the browser.

**URL Session**
Saves state based on the exact URL. It will reset the settings whenever the URL changes.

**Keep across Origin**
Shares the same state across any page within the current origin.`),t.add({clear:()=>{localStorage.removeItem("threejs-inspector"),location.reload()}},"clear").name("Clear Settings"),this._getExtensions().then(t=>{for(let i of t)i.active=!1,i.loaded=!1,i.tab=null,this.extensions[i.name]=i,i.ui=e.add({[i.name]:!1},i.name).onChange(async e=>{this.setActiveExtension(i.name,e),e?_.activeExtensions[i.name]={name:i.name,url:i.url}:delete _.activeExtensions[i.name],this._updateExtensionUI(i),U()}),void 0!==_.activeExtensions[i.name]&&i.ui.setValue(!0)})}async setActiveExtension(e,t){let i=this.extensions[e],n=this.inspector;i&&(t?await this._loadExtension(n,i):await this._unloadExtension(n,i))}_updateExtensionUI(e){e.active&&void 0===_.activeExtensions[e.name]?(e.ui.checkbox.checked=!0,e.ui.domElement.style.setProperty("--accent-color","var(--color-green)")):e.ui.domElement.style.removeProperty("--accent-color")}async _unloadExtension(e,t){!1!==t.active&&(e.removeTab(t.tab),t.active=!1,t.loaded=!1,t.tab=null,this._updateExtensionUI(t),this.dispatchEvent({type:"extensionremoved",name:t.name}))}async _loadExtension(e,t){if(!0===t.active)return;t.active=!0,new URL(t.url,D.url).href;let i=await Promise.resolve().then(()=>{let e=Error("Cannot find module as expression is too dynamic");throw e.code="MODULE_NOT_FOUND",e}),n=Object.keys(i),s=new i[n[0]];e.addTab(s),t.loaded=!0,t.tab=s,this._updateExtensionUI(t),this.dispatchEvent({type:"extensionadded",name:t.name,tab:s})}async _getExtensions(){return V}}let G=new i.wq,X='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><polyline points="5 8 1 12 5 16"></polyline><polyline points="19 8 23 12 19 16"></polyline></svg>',q='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',Y='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',K=(0,t.Fn)(([e,i,n])=>{let s=(0,t.uniform)(0);(0,t.OnMaterialUpdate)(()=>{let{width:e,height:t}=i.value;s.value=e/t});let r=n.div(s),a=e.sub(.5),o=(0,t.vec2)(a.x.mul(r),a.y).add(.5),l=(0,t.vec2)(a.x,a.y.div(r)).add(.5),d=n.greaterThan(s).select(o,l),h=(0,t.step)(0,d.x).mul((0,t.step)(d.x,1)).mul((0,t.step)(0,d.y)).mul((0,t.step)(d.y,1));return(0,t.vec3)(d,h)});class Z extends f{constructor(e={}){super("Viewer",e),this.content.style.overflow="hidden",this.maximizedByFullscreenButton=!1;let t=document.createElement("div");t.className="toolbar";let i=document.createElement("button");i.className="viewer-back-btn",i.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>',i.title="Back",i.style.display="none",t.appendChild(i);let n=document.createElement("span");n.textContent="View:",t.appendChild(n);let s=document.createElement("select");s.className="select",s.style.width="200px";let r=document.createElement("option");r.value="list",r.textContent="List",s.appendChild(r),t.appendChild(s);let a=new v("Viewer","Name");a.setGridStyle("150px minmax(200px, 2fr)"),a.domElement.style.minWidth="400px",this.nodeList=a,this.content.appendChild(t);let o=document.createElement("div");o.className="list-scroll-wrapper",o.style.flexGrow="1",o.style.overflowY="auto",o.style.minHeight="0",o.appendChild(a.domElement),this.content.appendChild(o);let l=document.createElement("div");l.className="full-viewer-container",l.style.touchAction="none",this.content.appendChild(l);let d=new x("User Defined");d.setCollapsible(!0),a.add(d),this.itemLibrary=new Map,this.folderLibrary=new Map,this.canvasNodes=new Map,this.currentDataList=[],this.nodes=d,this.scrollWrapper=o,this.fullViewerContainer=l,this.select=s,this.backBtn=i,this.activeFullNodeId=null,this.pendingRestoreView=!0,this.splitActive=!1,this.splitCanvasData=null,this.splitOverlay=null,this.splitLine=null,this.splitQuad=null,this.splitMaterial=null,this.splitUniforms=null,this.splitCanvas=null,this.splitCanvasTarget=null,i.addEventListener("click",()=>{this.splitActive&&this.stopSplitMode(),s.value="list",this.showListView(),this.maximizedByFullscreenButton&&(this.profiler&&this.profiler.panel.classList.contains("maximized")&&this.profiler.toggleMaximize(),this.maximizedByFullscreenButton=!1),this.saveLastView()}),s.addEventListener("change",()=>{let e=s.value;"list"===e?this.showListView():this.showNodeView(e),this.saveLastView()}),this.isDraggingThumbnail=!1,this.activeSourceCanvas=null,this.activePointerIds=new Set;let h=e=>{if(!this.isDraggingThumbnail||!this.activeSourceCanvas)return;let t=this.inspector.getRenderer();e.isForwarded||(e.stopImmediatePropagation(),e.preventDefault(),this.forwardEvent(e,this.activeSourceCanvas,t.domElement),("pointerup"===e.type||"pointercancel"===e.type)&&(this.activePointerIds.delete(e.pointerId),0===this.activePointerIds.size&&(this.isDraggingThumbnail=!1,this.activeSourceCanvas=null)))};window.addEventListener("pointermove",h,!0),window.addEventListener("pointerup",h,!0),window.addEventListener("pointercancel",h,!0)}getFolder(e){let t=this.folderLibrary.get(e);return void 0===t&&((t=new x(e)).setCollapsible(!0),this.folderLibrary.set(e,t),this.nodeList.add(t)),t}hide(){super.hide(),this.maximizedByFullscreenButton=!1,this.isDraggingThumbnail=!1,this.activeSourceCanvas=null,this.activePointerIds.clear(),this.splitActive&&this.stopSplitMode()}addNodeItem(e){let t=this.itemLibrary.get(e.id);if(void 0===t){let i=e.name,n=e.canvasTarget.domElement,s=document.createElement("div");s.className="node-canvas-wrapper",s.style.position="relative",s.style.display="inline-block",s.style.width="140px",s.style.height="140px",s.style.touchAction="none";let r=document.createElement("button");r.className="node-canvas-detach-btn",r.title="View full size",r.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"></line><polyline points="7 7 17 7 17 17"></polyline></svg>',r.onclick=t=>{t.stopPropagation(),this.splitActive&&this.stopSplitMode(),this.select.value=e.id,this.showNodeView(e.id),this.saveLastView()};let a=document.createElement("button");a.className="node-canvas-fullscreen-btn",a.title="Fullscreen view",a.innerHTML=q,a.onclick=t=>{t.stopPropagation(),this.splitActive&&this.splitCanvasData===e&&this.splitFullscreen?this.stopSplitMode():(this.splitFullscreen=!0,this.startSplitMode(e))};let o=document.createElement("button");o.className="node-canvas-split-btn",o.title="Interactive split screen",o.innerHTML=X,o.onclick=t=>{t.stopPropagation(),this.splitActive&&this.splitCanvasData===e&&!this.splitFullscreen?this.stopSplitMode():(this.splitFullscreen=!1,this.startSplitMode(e))},s.appendChild(n),s.appendChild(r),s.appendChild(a),s.appendChild(o),this.setupEventForwarding(n),e.domElement=n,e.wrapperElement=s,e.splitBtn=o,e.fullscreenBtn=a,(t=new x(s,i)).itemRow.children[1].style["justify-content"]="flex-start",this.itemLibrary.set(e.id,t)}return t}setupEventForwarding(e){e.style.touchAction="none";let t=t=>{let i=this.inspector.getRenderer();if(!i||!i.domElement)return;let n=i.domElement;this.isDraggingThumbnail=!0,this.activeSourceCanvas=e,this.activePointerIds.add(t.pointerId),this.forwardEvent(t,e,n)};e.addEventListener("pointerdown",t);let i=t=>{let i=this.inspector.getRenderer();i&&i.domElement&&(t.preventDefault(),t.stopPropagation(),this.forwardEvent(t,e,i.domElement))};e.addEventListener("wheel",i,{passive:!1});let n=t=>{let i=this.inspector.getRenderer();i&&i.domElement&&(t.stopPropagation(),"contextmenu"===t.type&&t.preventDefault(),this.forwardEvent(t,e,i.domElement))};e.addEventListener("click",n),e.addEventListener("dblclick",n),e.addEventListener("contextmenu",n)}forwardEvent(e,t,i){let n,s=t.getBoundingClientRect(),r=i.getBoundingClientRect(),a=(e.clientX-s.left)/s.width,o=(e.clientY-s.top)/s.height,l=r.left+a*r.width,d=r.top+o*r.height,h=l+window.scrollX,p=d+window.scrollY,c={bubbles:!0,cancelable:!0,view:window,clientX:l,clientY:d,screenX:l+window.screenX,screenY:d+window.screenY,pageX:h,pageY:p,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,altKey:e.altKey,metaKey:e.metaKey,buttons:e.buttons,button:e.button};(n=e instanceof WheelEvent?new WheelEvent(e.type,{...c,deltaX:e.deltaX,deltaY:e.deltaY,deltaZ:e.deltaZ,deltaMode:e.deltaMode}):window.PointerEvent&&e instanceof PointerEvent?new PointerEvent(e.type,{...c,pointerId:e.pointerId,width:e.width,height:e.height,pressure:e.pressure,tiltX:e.tiltX,tiltY:e.tiltY,pointerType:e.pointerType,isPrimary:e.isPrimary}):new MouseEvent(e.type,c)).isForwarded=!0,i.dispatchEvent(n)}init(e){super.init(e);let t=()=>{let t=e.profiler.position;this.setViewMode("top"===t||"bottom"===t?"grid":"list")};e.profiler.addEventListener("resize",t),t()}setViewMode(e){this.nodeList&&("grid"===e?this.nodeList.domElement.style.minWidth="0":this.nodeList.domElement.style.minWidth="400px",this.nodeList.setViewMode(e))}showListView(){if(this.activeFullNodeId){let e=Array.from(this.canvasNodes.values()).find(e=>String(e.id)===String(this.activeFullNodeId));e&&(e.wrapperElement.appendChild(e.domElement),e.domElement.style.width="",e.domElement.style.height="",e.canvasTarget.setSize(140,140),this.inspector.getRenderer().backend.delete(e.canvasTarget)),this.activeFullNodeId=null}this.scrollWrapper.style.display="",this.fullViewerContainer.style.display="none",this.backBtn.style.display="none"}showNodeView(e){this.activeFullNodeId&&String(this.activeFullNodeId)!==String(e)&&this.showListView();let t=Array.from(this.canvasNodes.values()).find(t=>String(t.id)===String(e));if(t){this.addNodeItem(t),this.activeFullNodeId=e,this.backBtn.style.display="flex",this.scrollWrapper.style.display="none",this.fullViewerContainer.style.display="flex",this.fullViewerContainer.appendChild(t.domElement),t.domElement.style.width="100%",t.domElement.style.height="100%";let i=this.fullViewerContainer.getBoundingClientRect(),n=i.width||this.content.clientWidth,s=i.height||this.content.clientHeight-38;t.canvasTarget.setSize(n,s),this.inspector.getRenderer().backend.delete(t.canvasTarget)}}get isActive(){return!!this.splitActive||super.isActive}set isActive(e){super.isActive=e}startSplitMode(e){let s;this.profiler&&this.profiler.panel.classList.contains("visible")&&this.profiler.togglePanel(),this.splitActive=!0,this.splitCanvasData=e,this.splitX=.5;let r=this.inspector.getRenderer(),a=r.domElement,o=a.getBoundingClientRect(),l=document.fullscreenElement||this.profiler.domElement,d=l.getBoundingClientRect(),h=o.left-d.left,p=o.top-d.top;if(this.splitCanvas||(this.splitCanvas=document.createElement("canvas"),this.splitCanvas.style.position="absolute",this.splitCanvas.style.pointerEvents="none",this.splitCanvas.style.zIndex="998",this.splitCanvasTarget=new n.q3(this.splitCanvas),this.splitCanvasTarget.setPixelRatio(window.devicePixelRatio)),this.splitCanvas.style.left=`${h}px`,this.splitCanvas.style.top=`${p}px`,this.splitCanvas.style.width=`${o.width}px`,this.splitCanvas.style.height=`${o.height}px`,this.splitCanvasTarget.setSize(o.width,o.height),r.backend.delete(this.splitCanvasTarget),l.appendChild(this.splitCanvas),this.splitFullscreen)this.splitOverlay&&this.splitOverlay.parentElement&&this.splitOverlay.parentElement.removeChild(this.splitOverlay);else{if(!this.splitOverlay){let e=document.createElement("div");e.className="split-screen-overlay three-inspector";let t=document.createElement("div");t.className="split-screen-line",e.appendChild(t);let i=!1,n=e=>{if(!i)return;let n=a.getBoundingClientRect(),s=Math.max(0,Math.min(1,(e.clientX-n.left)/n.width));this.splitX=s,t.style.left=`${100*s}%`,this.splitUniforms&&this.splitUniforms.splitX&&(this.splitUniforms.splitX.value=s)};t.addEventListener("pointerdown",e=>{i=!0,t.classList.add("active"),e.preventDefault()}),window.addEventListener("pointermove",n),window.addEventListener("pointerup",()=>{i=!1,t.classList.remove("active")}),this.splitOverlay=e,this.splitLine=t}this.splitOverlay.style.left=`${h}px`,this.splitOverlay.style.top=`${p}px`,this.splitOverlay.style.width=`${o.width}px`,this.splitOverlay.style.height=`${o.height}px`,this.splitLine.style.left="50%",l.appendChild(this.splitOverlay)}this.splitUniforms||(this.splitUniforms={splitX:(0,t.uniform)(.5),viewportWidth:(0,t.uniform)(o.width)}),this.splitUniforms.splitX.value=.5,this.splitUniforms.viewportWidth.value=o.width;let c=e.inspectNode.context({getUV:()=>t.screenUV}),m=(0,t.renderOutput)((0,t.vec4)((0,t.vec3)(c),1),i.rK,r.outputColorSpace);s=this.splitFullscreen?m:(0,t.Fn)(()=>(t.screenUV.x.lessThan(this.splitUniforms.splitX).discard(),m))(),this.splitMaterial&&this.splitMaterial.dispose(),this.splitMaterial=new t.NodeMaterial,this.splitMaterial.outputNode=s,this.splitMaterial.depthTest=!1,this.splitMaterial.depthWrite=!1,this.splitQuad?this.splitQuad.material=this.splitMaterial:this.splitQuad=new t.QuadMesh(this.splitMaterial),this.updateSplitButtonsState()}stopSplitMode(){this.splitActive=!1,this.splitCanvasData=null,this.splitFullscreen=!1,this.splitOverlay&&this.splitOverlay.parentElement&&this.splitOverlay.parentElement.removeChild(this.splitOverlay),this.splitCanvas&&this.splitCanvas.parentElement&&this.splitCanvas.parentElement.removeChild(this.splitCanvas),this.updateSplitButtonsState()}updateSplitButtonsState(){for(let e of(this.splitActive?this.backBtn.style.display="":"list"===this.select.value?this.backBtn.style.display="none":this.backBtn.style.display="",this.canvasNodes.values()))e.splitBtn&&e.fullscreenBtn&&(this.splitActive&&this.splitCanvasData===e?this.splitFullscreen?(e.fullscreenBtn.classList.add("active"),e.fullscreenBtn.innerHTML=Y,e.fullscreenBtn.title="Exit Fullscreen",e.splitBtn.classList.remove("active"),e.splitBtn.innerHTML=X,e.splitBtn.title="Interactive split screen"):(e.splitBtn.classList.add("active"),e.splitBtn.innerHTML=Y,e.splitBtn.title="Exit Split Screen",e.fullscreenBtn.classList.remove("active"),e.fullscreenBtn.innerHTML=q,e.fullscreenBtn.title="Fullscreen view"):(e.splitBtn.classList.remove("active"),e.splitBtn.innerHTML=X,e.splitBtn.title="Interactive split screen",e.fullscreenBtn.classList.remove("active"),e.fullscreenBtn.innerHTML=q,e.fullscreenBtn.title="Fullscreen view"))}getCanvasDataByNode(e,s){let r=this.canvasNodes.get(s);if(void 0===r){var a;let o,l=document.createElement("canvas"),d=new n.q3(l);d.setPixelRatio(window.devicePixelRatio),d.setSize(140,140);let h=s.id,{path:p,name:c}=-1===(o=(a=(s.getName()||"(unnamed)").replace(/([a-z0-9])([A-Z])/g,"$1 $2").trim()).lastIndexOf("/"))?{path:"",name:a.trim()}:{path:a.substring(0,o).trim(),name:a.substring(o+1).trim()},m=(0,t.uniform)(1),u=(0,t.float)(1),g=null!==s.callback?s.callback(s.node):s.node,b=null;!0!==g.isTextureNode&&!0!==g.isPassNode&&((b=(0,t.rtt)(g)).uvNode=null,g=b);let f=g.context({getUV:e=>{let i=K(t.screenUV,e,m),n=i.xy;return u.assign(i.z),n}}),v=(0,t.vec4)((0,t.vec3)(f),1).mul(u);v=(0,t.renderOutput)(v,i.rK,e.outputColorSpace);let x=new t.NodeMaterial;x.outputNode=v;let y=new t.QuadMesh(x);y.name="Viewer - "+c,r={id:h,name:c,path:p,node:s,inspectNode:g,rttNode:b,quad:y,canvasTarget:d,material:x,canvasAspect:m},this.canvasNodes.set(s,r)}return r}update(e){let n=e.getRenderer();if(this.splitActive){let e=n.domElement.getBoundingClientRect();if(e.width<=0||e.height<=0)return;let s=document.fullscreenElement||this.profiler.domElement,r=s.getBoundingClientRect(),a=e.left-r.left,o=e.top-r.top;this.splitCanvas.parentElement!==s&&s.appendChild(this.splitCanvas),this.splitOverlay&&!this.splitFullscreen&&this.splitOverlay.parentElement!==s&&s.appendChild(this.splitOverlay),this.splitCanvas.style.left=`${a}px`,this.splitCanvas.style.top=`${o}px`,this.splitCanvas.style.width=`${e.width}px`,this.splitCanvas.style.height=`${e.height}px`,this.splitOverlay&&!this.splitFullscreen&&(this.splitOverlay.style.left=`${a}px`,this.splitOverlay.style.top=`${o}px`,this.splitOverlay.style.width=`${e.width}px`,this.splitOverlay.style.height=`${e.height}px`),(this.splitCanvasTarget.width!==e.width||this.splitCanvasTarget.height!==e.height)&&(this.splitCanvasTarget.setSize(e.width,e.height),this.splitUniforms&&this.splitUniforms.viewportWidth&&(this.splitUniforms.viewportWidth.value=e.width),n.backend.delete(this.splitCanvasTarget));let l=n.getCanvasTarget(),d=n.getClearColor(new i.Es),h=n.getClearAlpha(),p=t.RendererUtils.resetRendererState(n);n.toneMapping=i.rK,n.outputColorSpace=i.Rg,n.setCanvasTarget(this.splitCanvasTarget),n.setClearColor(0,0),this.splitQuad.render(n),n.setCanvasTarget(l),n.setClearColor(d,h),t.RendererUtils.restoreRendererState(n,p)}let s=e.getNodes();if(s.length>0){if(!n.backend.isWebGPUBackend)return;this.isVisible||this.show()}if(!this.isActive)return;let r=s.map(e=>this.getCanvasDataByNode(n,e)),a=r.length!==this.currentDataList.length;if(!a){for(let e=0;e<r.length;e++)if(r[e].id!==this.currentDataList[e].id){a=!0;break}}if(a){let e=this.select.value;for(;this.select.options.length>1;)this.select.remove(1);for(let e of r){let t=document.createElement("option");t.value=e.id,t.textContent=e.path?`${e.path} / ${e.name}`:e.name,this.select.appendChild(t)}let t=!1;if(this.pendingRestoreView){let e=m("viewerLastView");if("list"!==e){for(let i=0;i<this.select.options.length;i++)if(this.select.options[i].textContent===e){this.select.selectedIndex=i;let e=this.select.options[i].value;this.showNodeView(e),t=!0,this.pendingRestoreView=!1;break}}else this.pendingRestoreView=!1}if(!t){let t=!1;for(let i=0;i<this.select.options.length;i++)if(this.select.options[i].value===e){this.select.selectedIndex=i,t=!0;break}t||(this.select.value="list",this.showListView())}}if(this.activeFullNodeId){let e=r.find(e=>String(e.id)===String(this.activeFullNodeId));if(e){let t=this.fullViewerContainer.getBoundingClientRect(),i=t.width||this.content.clientWidth,s=t.height||this.content.clientHeight-38;(e.canvasTarget.domElement.width!==i||e.canvasTarget.domElement.height!==s)&&(e.canvasTarget.setSize(i,s),n.backend.delete(e.canvasTarget))}}for(let e of[...this.currentDataList])if(this.itemLibrary.has(e.id)&&-1===r.indexOf(e)){let t=this.itemLibrary.get(e.id),i=t.parent;i.remove(t),this.folderLibrary.has(i.data[0])&&0===i.children.length&&(i.parent.remove(i),this.folderLibrary.delete(i.data[0])),this.itemLibrary.delete(e.id)}let o={};for(let e of r){let s=this.addNodeItem(e),r=n.getCanvasTarget(),a=e.path;if(a){let e=this.getFolder(a);void 0===o[a]&&(o[a]=0),(null===e.parent||s.parent!==e||e.children.indexOf(s)!==o[a])&&e.add(s),o[a]++}else s.parent||this.nodes.add(s);let l=[],d=r.getDrawingBufferSize(G);e.inspectNode.traverse(e=>{if(e.isRTTNode&&!0===e.autoResize){let t=e.width,i=e.height;e.width=d.width,e.height=d.height,e.setSize(d.width,d.height),l.push({node:e,oldWidth:t,oldHeight:i})}});let h=t.RendererUtils.resetRendererState(n);for(let s of(n.toneMapping=i.rK,n.outputColorSpace=i.Rg,n.setCanvasTarget(e.canvasTarget),e.canvasAspect&&(e.canvasAspect.value=e.canvasTarget.domElement.width/e.canvasTarget.domElement.height),e.quad.render(n),n.setCanvasTarget(r),t.RendererUtils.restoreRendererState(n,h),l))s.node.width=s.oldWidth,s.node.height=s.oldHeight}this.currentDataList=r}setActive(e){super.setActive(e)}saveLastView(){if("list"===this.select.value)u("viewerLastView","list");else{let e=this.select.options[this.select.selectedIndex];e&&u("viewerLastView",e.textContent)}}dispose(){for(let e of(this.splitActive&&this.stopSplitMode(),this.splitCanvas&&(this.splitCanvas.parentElement&&this.splitCanvas.parentElement.removeChild(this.splitCanvas),this.splitCanvas=null),this.splitCanvasTarget&&(this.splitCanvasTarget.dispose(),this.splitCanvasTarget=null),this.splitMaterial&&(this.splitMaterial.dispose(),this.splitMaterial=null),this.canvasNodes.values()))e.canvasTarget.dispose(),e.material.dispose(),null!==e.rttNode&&e.rttNode.dispose();this.canvasNodes.clear(),super.dispose()}}class Q extends f{constructor(e={}){super("Timeline",e),this.content.style.overflow="hidden",this.isRecording=!1,this.frames=[],this.baseTriangles=0,this.currentFrame=null,this.isHierarchicalView=!0,this.activeBlocks=new Map,this.domPool=[],this.originalBackend=null,this.originalMethods=new Map,this.renderer=null,this.graph=new p(500),this.graph.addLine("fps","var( --color-fps )"),this.graph.addLine("calls","var( --color-call )"),this.graph.addLine("triangles","var( --color-red )"),this.buildHeader(),this.buildUI(),window.addEventListener("resize",()=>{this.isActive&&!this.isRecording&&this.frames.length>0&&this.renderSlider()})}init(e){super.init(e),this.profiler.addEventListener("resize",()=>{this.isActive&&!this.isRecording&&this.frames.length>0&&this.renderSlider()})}setActive(e){super.setActive(e),e&&!this.isRecording&&this.frames.length>0&&this.renderSlider()}buildHeader(){let e=document.createElement("div");e.className="toolbar",this.recordButton=document.createElement("button"),this.recordButton.className="console-copy-button",this.recordButton.title="Record",this.recordButton.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="4" fill="currentColor"></circle></svg>',this.recordButton.style.padding="0 10px",this.recordButton.style.lineHeight="24px",this.recordButton.style.display="flex",this.recordButton.style.alignItems="center",this.recordButton.addEventListener("click",()=>this.toggleRecording());let t=document.createElement("button");t.className="console-copy-button",t.title="Clear",t.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>',t.style.padding="0 10px",t.style.lineHeight="24px",t.style.display="flex",t.style.alignItems="center",t.addEventListener("click",()=>this.clear()),this.viewModeSelect=document.createElement("select"),this.viewModeSelect.className="select",this.viewModeSelect.style.width="120px",this.viewModeSelect.style.marginRight="10px";let i=document.createElement("option");i.value="hierarchy",i.textContent="Hierarchy",this.viewModeSelect.appendChild(i);let n=document.createElement("option");n.value="counts",n.textContent="Count",this.viewModeSelect.appendChild(n),this.viewModeSelect.value=this.isHierarchicalView?"hierarchy":"counts",this.viewModeSelect.addEventListener("change",()=>{this.isHierarchicalView="hierarchy"===this.viewModeSelect.value,void 0!==this.selectedFrameIndex&&-1!==this.selectedFrameIndex&&this.selectFrame(this.selectedFrameIndex)}),this.recordRefreshButton=document.createElement("button"),this.recordRefreshButton.className="console-copy-button",this.recordRefreshButton.title="Refresh & Record",this.recordRefreshButton.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><circle cx="12" cy="12" r="3" fill="currentColor"></circle></svg>',this.recordRefreshButton.style.padding="0 10px",this.recordRefreshButton.style.lineHeight="24px",this.recordRefreshButton.style.display="flex",this.recordRefreshButton.style.alignItems="center",this.recordRefreshButton.addEventListener("click",()=>{let e=m("timeline");e.recording=!0,u("timeline",e),window.location.reload()}),this.exportButton=document.createElement("button"),this.exportButton.className="console-copy-button",this.exportButton.title="Export",this.exportButton.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',this.exportButton.style.padding="0 10px",this.exportButton.style.lineHeight="24px",this.exportButton.style.display="flex",this.exportButton.style.alignItems="center",this.exportButton.addEventListener("click",()=>this.exportData());let s=document.createElement("div");s.className="console-buttons-group",s.appendChild(this.recordButton),s.appendChild(this.recordRefreshButton),s.appendChild(this.exportButton),s.appendChild(t);let r=document.createElement("div");r.style.display="flex",r.style.alignItems="center",r.style.color="var(--text-primary)",r.style.alignSelf="center",this.frameInfo=document.createElement("span"),this.frameInfo.style.display="inline-flex",this.frameInfo.style.alignItems="center",this.frameInfo.style.marginLeft="5px",this.frameInfo.style.fontFamily="monospace",this.frameInfo.style.color="var(--text-secondary)",this.frameInfo.style.fontSize="12px",r.appendChild(this.viewModeSelect),r.appendChild(this.frameInfo),e.appendChild(r),e.appendChild(s),this.content.appendChild(e)}buildUI(){let e=document.createElement("div");e.style.display="flex",e.style.flexDirection="column",e.style.flex="1",e.style.minHeight="0",e.style.marginTop="10px",e.style.width="100%";let t=document.createElement("div");t.style.height="60px",t.style.minHeight="60px",t.style.borderBottom="1px solid var(--border-color)",t.style.backgroundColor="var(--background-color)",this.graphSlider=document.createElement("div"),this.graphSlider.style.height="100%",this.graphSlider.style.margin="0 10px",this.graphSlider.style.position="relative",this.graphSlider.style.cursor="crosshair",this.graphSlider.style.touchAction="none",t.appendChild(this.graphSlider),this.graph.domElement.style.width="0",this.graph.domElement.style.minWidth="100%",this.graph.domElement.style.height="100%",this.graphSlider.appendChild(this.graph.domElement),this.hoverIndicator=document.createElement("div"),this.hoverIndicator.style.position="absolute",this.hoverIndicator.style.top="0",this.hoverIndicator.style.bottom="0",this.hoverIndicator.style.width="1px",this.hoverIndicator.style.backgroundColor="rgba(255, 255, 255, 0.3)",this.hoverIndicator.style.pointerEvents="none",this.hoverIndicator.style.display="none",this.hoverIndicator.style.zIndex="9",this.hoverIndicator.style.transform="translateX(-50%)",this.graphSlider.appendChild(this.hoverIndicator),this.playhead=document.createElement("div"),this.playhead.style.position="absolute",this.playhead.style.top="0",this.playhead.style.bottom="0",this.playhead.style.width="2px",this.playhead.style.backgroundColor="var(--color-red)",this.playhead.style.boxShadow="0 0 4px rgba(255,0,0,0.5)",this.playhead.style.pointerEvents="none",this.playhead.style.display="none",this.playhead.style.zIndex="10",this.playhead.style.transform="translateX(-50%)",this.graphSlider.appendChild(this.playhead);let i=document.createElement("div");i.style.position="absolute",i.style.top="0",i.style.left="50%",i.style.transform="translate(-50%, 0)",i.style.width="0",i.style.height="0",i.style.borderLeft="6px solid transparent",i.style.borderRight="6px solid transparent",i.style.borderTop="8px solid var(--color-red)",this.playhead.appendChild(i),this.graphSlider.tabIndex=0,this.graphSlider.style.outline="none";let n=!1,s=e=>{if(this.isRecording||0===this.frames.length)return;let t=this.graphSlider.getBoundingClientRect(),i=e.clientX-t.left;i=Math.max(0,Math.min(i,t.width)),this.fixedScreenX=i;let n=this.graph.lines.calls.points.length;if(0===n)return;let s=t.width/(this.graph.maxPoints-1),r=Math.round((i-(t.width-(n-1)*s))/s);(r=Math.max(0,Math.min(r,n-1)))>=n-2?this.isTrackingLatest=!0:this.isTrackingLatest=!1;let a=r;this.frames.length>n&&(a+=this.frames.length-n),this.playhead.style.display="block",this.selectFrame(a)};this.graphSlider.addEventListener("pointerdown",e=>{this.isRecording||(n=!0,this.isManualScrubbing=!0,this.graphSlider.focus(),s(e))}),this.graphSlider.addEventListener("pointerenter",()=>{this.frames.length>0&&!this.isRecording&&(this.hoverIndicator.style.display="block")}),this.graphSlider.addEventListener("pointerleave",()=>{this.hoverIndicator.style.display="none"}),this.graphSlider.addEventListener("pointermove",e=>{if(0===this.frames.length||this.isRecording)return;let t=this.graphSlider.getBoundingClientRect(),i=e.clientX-t.left;i=Math.max(0,Math.min(i,t.width));let n=this.graph.lines.calls.points.length;if(n>0){let e=t.width/(this.graph.maxPoints-1),s=t.width-(n-1)*e,r=Math.round((i-s)/e),a=s+(r=Math.max(0,Math.min(r,n-1)))*e;a=Math.max(1,Math.min(a,t.width-1)),this.hoverIndicator.style.left=a+"px"}else{let e=Math.max(1,Math.min(i,t.width-1));this.hoverIndicator.style.left=e+"px"}}),this.graphSlider.addEventListener("keydown",e=>{if(0===this.frames.length||this.isRecording)return;let t=this.selectedFrameIndex;if("ArrowLeft"===e.key?(t=Math.max(0,this.selectedFrameIndex-1),e.preventDefault()):"ArrowRight"===e.key&&(t=Math.min(this.frames.length-1,this.selectedFrameIndex+1),e.preventDefault()),t!==this.selectedFrameIndex){this.selectFrame(t);let e=this.graph.lines.calls.points.length;if(e>0){let i=t;this.frames.length>e&&(i=t-(this.frames.length-e)),i>=e-2?this.isTrackingLatest=!0:this.isTrackingLatest=!1;let n=this.graphSlider.getBoundingClientRect(),s=n.width/(this.graph.maxPoints-1),r=n.width-(e-1)*s;this.fixedScreenX=r+i*s}}}),window.addEventListener("pointermove",e=>{if(n){s(e);let t=this.graphSlider.getBoundingClientRect(),i=e.clientX-t.left;i=Math.max(0,Math.min(i,t.width));let n=this.graph.lines.calls.points.length;if(n>0){let e=t.width/(this.graph.maxPoints-1),s=t.width-(n-1)*e,r=Math.round((i-s)/e),a=s+(r=Math.max(0,Math.min(r,n-1)))*e;a=Math.max(1,Math.min(a,t.width-1)),this.hoverIndicator.style.left=a+"px"}else{let e=Math.max(1,Math.min(i,t.width-1));this.hoverIndicator.style.left=e+"px"}}}),window.addEventListener("pointerup",()=>{n=!1,this.isManualScrubbing=!1}),e.appendChild(t);let r=document.createElement("div");r.style.flex="1",r.style.display="flex",r.style.flexDirection="column",r.style.overflow="hidden",this.timelineTrack=document.createElement("div"),this.timelineTrack.style.flex="1",this.timelineTrack.style.overflowY="auto",this.timelineTrack.style.margin="10px",this.timelineTrack.style.marginTop="8px",this.timelineTrack.style.backgroundColor="var(--background-color)",this.timelineTrack.style.position="relative",r.appendChild(this.timelineTrack),this.timelineContent=document.createElement("div"),this.timelineContent.style.position="relative",this.timelineContent.style.width="100%",this.timelineTrack.appendChild(this.timelineContent),this.timelineTrack.addEventListener("scroll",()=>{!this.isRecording&&this.frames.length>0&&this.updateVisibleBlocks()}),e.appendChild(r),this.content.appendChild(e)}setRenderer(e){this.renderer=e;let t=m("timeline");t.recording&&(t.recording=!1,u("timeline",t),this.toggleRecording())}toggleRecording(){this.renderer?(this.isRecording=!this.isRecording,this.isRecording?(this.recordButton.title="Stop",this.recordButton.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect></svg>',this.recordButton.style.color="var(--color-red)",this.startRecording()):(this.recordButton.title="Record",this.recordButton.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="4" fill="currentColor"></circle></svg>',this.recordButton.style.color="",this.stopRecording(),this.renderSlider())):console.warn("Timeline: No renderer defined.")}startRecording(){this.frames=[],this.currentFrame=null,this.selectedFrameIndex=-1,this.fixedScreenX=0,this.isTrackingLatest=!0,this.isManualScrubbing=!1,this.clear(),this.frameInfo.textContent="Recording...";let e=this.renderer.backend;for(let t of Object.getOwnPropertyNames(Object.getPrototypeOf(e)).filter(e=>"constructor"!==e)){let i=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),t);if(i&&(i.get||i.set))continue;let n=e[t];"function"==typeof n&&"string"==typeof t&&(this.originalMethods.set(t,n),e[t]=(...i)=>{if(t.toLowerCase().includes("timestamp")||t.startsWith("get")||t.startsWith("set")||t.startsWith("has")||t.startsWith("_")||t.startsWith("needs"))return n.apply(e,i);let s=this.renderer.info.frame;if(!this.currentFrame||this.currentFrame.id!==s){if(this.currentFrame){this.resolveIndirectTriangles(this.currentFrame),this.currentFrame.fps=this.renderer.inspector?this.renderer.inspector.fps:0,isFinite(this.currentFrame.fps)||(this.currentFrame.fps=0);let e=this.currentFrame.triangles||0;if(e>this.baseTriangles){let t=this.baseTriangles;if(this.baseTriangles=e,t>0){let e=t/this.baseTriangles,i=this.graph.lines.triangles.points;for(let t=0;t<i.length;t++)i[t]*=e}}let t=this.baseTriangles>0?e/this.baseTriangles*60:0;this.graph.addPoint("calls",this.currentFrame.calls.length),this.graph.addPoint("fps",this.currentFrame.fps),this.graph.addPoint("triangles",t),this.graph.update()}this.currentFrame={id:s,calls:[],fps:0,triangles:0,indirectDraws:[]},this.frames.push(this.currentFrame),this.frames.length>500&&this.frames.shift()}let r={method:t,target:i[0]},a=this.getCallDetail(t,i);if(a){if(r.details=a,void 0!==a.triangles)this.currentFrame.triangles+=a.triangles;else if(!0===a.indirect){let e=i[0];this.currentFrame.indirectDraws.push({details:a,attribute:e.getIndirect(),offset:e.getIndirectOffset()})}}return this.currentFrame.calls.push(r),n.apply(e,i)})}}stopRecording(){if(this.originalMethods.size>0){let e=this.renderer.backend;for(let[t,i]of this.originalMethods.entries())e[t]=i;this.originalMethods.clear(),this.currentFrame&&(this.resolveIndirectTriangles(this.currentFrame),this.currentFrame.fps=this.renderer.inspector?this.renderer.inspector.fps:0)}}resolveIndirectTriangles(e){let t=e.indirectDraws;if(!t||0===t.length)return;e.indirectDraws=null;let i=new Map;for(let e of t)!1===i.has(e.attribute)&&i.set(e.attribute,this.renderer.getArrayBufferAsync(e.attribute));Promise.all(t.map(e=>i.get(e.attribute))).then(i=>{for(let n=0;n<t.length;n++){let s=t[n],r=new Uint32Array(i[n]),a=Array.isArray(s.offset)?s.offset:[s.offset],o=0;for(let e of a){let t=e/4;o+=Math.floor(r[t]/3)*r[t+1]}s.details.triangles=o,e.triangles+=o}!1===this.isRecording&&this.frames.includes(e)&&this.renderSlider()})}clear(){this.frames=[],this.clearActiveBlocks(),this.timelineContent.innerHTML="",this.timelineContent.style.height="0px",this.playhead.style.display="none",this.frameInfo.textContent="",this.baseTriangles=0,this.graph.lines.calls.points=[],this.graph.lines.fps.points=[],this.graph.lines.triangles.points=[],this.graph.resetLimit(),this.graph.update()}exportData(){if(0===this.frames.length)return;let e=new Blob([JSON.stringify(this.frames,null,"	")],{type:"application/json"}),t=URL.createObjectURL(e),i=document.createElement("a");i.href=t,i.download="threejs-timeline.json",i.click(),URL.revokeObjectURL(t)}getRenderTargetDetails(e){let t=e.textures,n=[],s=e=>{switch(e.type){case i.tr:case i.Zi:return"8";case i.Fh:case i.Za:case i.HN:case i.F9:case i.Fi:return"16";case i._h:case i.MC:case i.h5:case i.bH:case i.CV:case i._L:return"32";default:return"?"}},r=e=>{switch(e.format){case i.jL:return"a";case i.Tr:case i.at:return"r";case i.V9:case i.PB:return"rg";case i.rs:case i.Sa:return"rgb";case i.tF:return"depth";case i.nE:return"depth-stencil";case i.W1:case i.Hi:default:return"rgba"}};for(let e=0;e<t.length;e++){let i=t[e],a=s(i),o=r(i),l=`[${e}]`;i.name&&!(i.isDepthTexture&&"depth"===i.name)&&(l+=` ${i.name}`),l+=` ${o} ${a} bpc`,n.push(l)}let a={target:e.name||"RenderTarget",[`attachments(${t.length})`]:"\n"+n.join("\n")};return e.depthTexture&&(a.depth=`${s(e.depthTexture)} bpc`),a}getCallDetail(e,t){switch(e){case"draw":{let e=t[0],i={object:e.object.name||e.object.type,material:e.material.name||e.material.type,geometry:e.geometry.name||e.geometry.type};if(e.getDrawParameters){let t=e.getDrawParameters();t&&(e.object.isMesh||e.object.isSprite)&&(!0===this.renderer.backend.isWebGPUBackend&&null!==e.getIndirect()?i.indirect=!0:(i.triangles=t.vertexCount/3,e.object.count>1&&(i.instance=e.object.count,i["triangles per instance"]=i.triangles,i.triangles*=i.instance)))}return i}case"beginRender":{let e=t[0],i={scene:this.renderer.inspector.currentRender.name||"unknown",camera:e.camera.name||e.camera.type};return e.renderTarget&&!e.renderTarget.isPostProcessingRenderTarget?Object.assign(i,this.getRenderTargetDetails(e.renderTarget)):i.target="CanvasTarget",i}case"beginCompute":return{compute:this.renderer.inspector.currentCompute.name||"unknown"};case"compute":{let e=t[1],i=t[2],n=t[4]||e.dispatchSize||e.count,s=e.name||e.type||"unknown",r=0;return i&&(r=i.length),{node:s,bindings:r,dispatch:n.isIndirectStorageBufferAttribute?"indirect":Array.isArray(n)?n.join(", "):n}}case"updateBinding":return{group:t[0].name||"unknown"};case"clear":{let e=t[3],i={color:t[0],depth:t[1],stencil:t[2]};if(e.renderTarget&&!e.renderTarget.isPostProcessingRenderTarget){let t=this.getRenderTargetDetails(e.renderTarget);t.depth&&(t["depth texture"]=t.depth,delete t.depth),Object.assign(i,t)}else i.target="CanvasTarget";return i}case"updateViewport":{let{x:e,y:i,width:n,height:s}=t[0].viewportValue;return{x:e,y:i,width:n,height:s}}case"updateScissor":{let{x:e,y:i,width:n,height:s}=t[0].scissorValue;return{x:e,y:i,width:n,height:s}}case"createProgram":case"destroyProgram":{let e=t[0];return{stage:e.stage,name:e.name||"unknown"}}case"createRenderPipeline":{let e=t[0];return{object:e.object&&(e.object.name||e.object.type)||"unknown",material:e.material&&(e.material.name||e.material.type)||"unknown"}}case"createComputePipeline":case"destroyComputePipeline":return{name:t[0].name||"unknown"};case"createBindings":case"updateBindings":{let e=t[0];return{group:e.name||"unknown",count:e.bindings.length}}case"createUniformBuffer":case"destroyUniformBuffer":{let e=t[0],i={group:e.groupNode.name||"unknown",size:e.byteLength+" bytes"};return e.name!==i.group&&(i.name=e.name),i}case"createNodeBuilder":{let e=t[0],i={object:e.name||e.type||"unknown"};return e.material&&(i.material=e.material.name||e.material.type||"unknown"),i}case"createAttribute":case"createIndexAttribute":case"createStorageAttribute":case"destroyAttribute":case"destroyIndexAttribute":case"destroyStorageAttribute":{let e=t[0],i={};return e.name&&(i.name=e.name),void 0!==e.count&&(i.count=e.count),void 0!==e.itemSize&&(i.itemSize=e.itemSize),i}case"copyFramebufferToTexture":{let e=t[0],i=t[2];return{target:this.getTextureName(e),width:i.z,height:i.w}}case"copyTextureToTexture":{let e=t[0],i=t[1];return{source:this.getTextureName(e),destination:this.getTextureName(i)}}case"updateSampler":{let e=t[0];return{magFilter:this.getTextureFilterName(e.magFilter),minFilter:this.getTextureFilterName(e.minFilter),wrapS:this.getTextureWrapName(e.wrapS),wrapT:this.getTextureWrapName(e.wrapT),anisotropy:e.anisotropy}}case"updateTexture":case"generateMipmaps":case"createTexture":case"destroyTexture":{let e=t[0],i={texture:this.getTextureName(e)};return e.image&&(void 0!==e.image.width&&(i.width=e.image.width),void 0!==e.image.height&&(i.height=e.image.height)),i}}return null}getTextureName(e){if(e.name)return e.name;for(let t of["isFramebufferTexture","isDepthTexture","isDataArrayTexture","isData3DTexture","isDataTexture","isCompressedArrayTexture","isCompressedTexture","isCubeTexture","isVideoTexture","isCanvasTexture","isTexture"])if(e[t])return t.replace("is","");return"Texture"}getTextureFilterName(e){return({1003:"Nearest",1004:"NearestMipmapNearest",1005:"NearestMipmapLinear",1006:"Linear",1007:"LinearMipmapNearest",1008:"LinearMipmapLinear"})[e]||e}getTextureWrapName(e){return({1e3:"Repeat",1001:"ClampToEdge",1002:"MirroredRepeat"})[e]||e}formatDetails(e){let t=[];for(let i in e)void 0!==e[i]&&t.push(`<span class="timeline-detail-key">${i}:</span> <span class="timeline-detail-value">${e[i]}</span>`);return 0===t.length?"":`<span class="timeline-detail-block">{ ${t.join('<span class="timeline-detail-sep">, </span>')} }</span>`}renderSlider(){if(0===this.frames.length){this.playhead.style.display="none",this.frameInfo.textContent="";return}this.graph.lines.calls.points=[],this.graph.lines.fps.points=[],this.graph.lines.triangles.points=[],this.graph.resetLimit();let e=this.frames;e.length>this.graph.maxPoints&&(e=e.slice(-this.graph.maxPoints),this.frames=e);let t=0;for(let i=0;i<e.length;i++){let n=e[i].triangles||0;n>t&&(t=n)}for(let i=0;i<e.length;i++){let n=e[i].triangles||0,s=t>0?n/t*60:0;this.graph.addPoint("calls",e[i].calls.length),this.graph.addPoint("fps",e[i].fps||0),this.graph.addPoint("triangles",s)}this.graph.update(),this.playhead.style.display="block";let i=0;-1!==this.selectedFrameIndex&&this.selectedFrameIndex<this.frames.length?i=this.selectedFrameIndex:this.frames.length>0&&(i=this.frames.length-1),this.selectFrame(i)}selectFrame(e){if(this.isRecording||e<0||e>=this.frames.length)return;this.selectedFrameIndex=e;let t=this.frames[e];this.renderTimelineTrack(t);let i=this.content.offsetWidth<800,n=(e,t)=>`<span class="timeline-info-group"><span class="timeline-info-dot ${e}"></span>${t}</span>`,s=Math.max(this.baseTriangles,t.triangles||0),r=i?t.triangles||0:(t.triangles||0)+" / "+s+(i?"":" triangles");this.frameInfo.innerHTML=(i?"":"Frame: ")+t.id+n("fps",(t.fps||0).toFixed(1)+(i?"":" FPS"))+n("call",t.calls.length+(i?"":" calls"))+n("red",r);let a=this.graphSlider.getBoundingClientRect(),o=this.graph.lines.calls.points.length;if(o>0){let t=a.width/(this.graph.maxPoints-1),i=e;this.frames.length>o&&(i=e-(this.frames.length-o));let n=a.width-(o-1)*t+i*t;n=Math.max(1,Math.min(n,a.width-1)),this.playhead.style.left=n+"px",this.playhead.style.display="block"}}createBlock(){let e=document.createElement("div");return e.style.display="flex",e.style.alignItems="center",e.style.padding="4px 8px",e.style.backgroundColor="rgba(255, 255, 255, 0.03)",e.style.fontFamily="monospace",e.style.fontSize="12px",e.style.color="var(--text-primary)",e.style.overflow="hidden",e.style.position="absolute",e.style.left="0",e.style.right="0",e.style.height="24px",e.style.boxSizing="border-box",e.arrow=document.createElement("span"),e.arrow.style.fontSize="10px",e.arrow.style.marginRight="8px",e.arrow.style.cursor="pointer",e.arrow.style.width="35px",e.arrow.style.textAlign="center",e.arrow.style.flexShrink="0",e.arrow.style.whiteSpace="nowrap",e.appendChild(e.arrow),e.titleSpan=document.createElement("span"),e.titleSpan.style.flex="1",e.titleSpan.style.minWidth="0",e.titleSpan.style.overflow="hidden",e.titleSpan.style.textOverflow="ellipsis",e.titleSpan.style.whiteSpace="nowrap",e.appendChild(e.titleSpan),e.addEventListener("click",t=>{e._groupId&&(t.stopPropagation(),this.collapsedGroups.has(e._groupId)?this.collapsedGroups.delete(e._groupId):this.collapsedGroups.add(e._groupId),this.renderTimelineTrack(this.frames[this.selectedFrameIndex]))}),e}clearActiveBlocks(){if(this.activeBlocks){for(let e of this.activeBlocks.values())e.remove(),this.domPool.push(e);this.activeBlocks.clear()}}updateVisibleBlocks(){if(!this.flatList||0===this.flatList.length)return void this.clearActiveBlocks();let e=this.timelineTrack.scrollTop,t=this.timelineTrack.clientHeight,i=Math.floor(e/26)-5,n=Math.ceil((e+t)/26)+5;i=Math.max(0,i),n=Math.min(this.flatList.length-1,n);let s=new Map;for(let[e,t]of this.activeBlocks.entries())e<i||e>n?(t.remove(),this.domPool.push(t)):s.set(e,t);this.activeBlocks=s;for(let e=i;e<=n;e++){let t=this.activeBlocks.get(e);t||(t=this.domPool.pop()||this.createBlock(),this.timelineContent.appendChild(t),this.activeBlocks.set(e,t));let i=this.flatList[e],n=i.call;t.style.top=26*e+"px",t.style.marginLeft=24*i.indent+"px",t.style.borderLeft="4px solid "+this.getColorForMethod(n.method),t._groupId=i.groupId;let s=t.querySelector(":scope > .info-icon");s&&s.remove(),t.titleSpan.textContent="";let r=document.createElement("span");if(r.textContent=n.method,t.titleSpan.appendChild(r),n.details){let e=`### ${n.method}
`;for(let t in n.details)void 0!==n.details[t]&&(e+=`**${t}**: ${n.details[t]}
`);let i=k(t.titleSpan,e);i.style.flexShrink="0",i.style.marginLeft="6px",i.style.display="inline-flex",i.style.verticalAlign="middle"}let a=document.createElement("span"),o=n.formatedDetails?n.formatedDetails:"";n.count>1&&(o+=` <span class="timeline-call-count">( ${n.count} )</span>`),o&&(a.innerHTML=o,t.titleSpan.appendChild(a)),i.groupId?(t.style.cursor="pointer",t.arrow.style.display="inline-block",t.arrow.textContent=i.isCollapsed?"[ + ]":"[ - ]"):(t.style.cursor="default",t.arrow.style.display="none")}}renderTimelineTrack(e){if(!this.isRecording){if(this.flatList=[],!e||0===e.calls.length){this.clearActiveBlocks(),this.timelineContent.innerHTML="",this.timelineContent.style.height="0px";return}if(this.collapsedGroups||(this.collapsedGroups=new Set),this.isHierarchicalView){let t=[],i=null;for(let n=0;n<e.calls.length;n++){let s=e.calls[n],r=s.method.startsWith("begin")||s.method.startsWith("finish"),a=s.details?this.formatDetails(s.details):"";i&&i.method===s.method&&i.formatedDetails===a&&!r?i.count++:(i={method:s.method,count:1,formatedDetails:a,target:s.target,details:s.details},t.push(i))}let n=0,s=[{isCollapsed:!1,id:"",beginCount:0}],r=new WeakMap;for(let e=0;e<t.length;e++){let i=t[e],a=0;i.target&&"object"==typeof i.target&&(a=r.get(i.target)||0,r.set(i.target,a+1));let o=s[s.length-1],l=null,d=!1;if(i.method.startsWith("begin")){let e=o.beginCount++;l=o.id+"/"+i.method+"-"+e,d=this.collapsedGroups.has(l)}o.isCollapsed||this.flatList.push({call:i,indent:n,groupId:l,isCollapsed:d,instanceIndex:a}),i.method.startsWith("begin")?(n++,s.push({isCollapsed:o.isCollapsed||d,id:l,beginCount:0})):i.method.startsWith("finish")&&(n=Math.max(0,n-1),s.pop())}}else{let t={};for(let i=0;i<e.calls.length;i++){let n=e.calls[i].method;n.startsWith("finish")||(t[n]=(t[n]||0)+1)}let i=Object.keys(t).map(e=>({method:e,count:t[e]}));i.sort((e,t)=>t.count-e.count);for(let e=0;e<i.length;e++){let t=i[e];this.flatList.push({call:t,indent:0,groupId:null,isCollapsed:!1,instanceIndex:0})}}this.timelineContent.style.height=26*this.flatList.length+"px",this.updateVisibleBlocks()}}getColorForMethod(e){return e.startsWith("begin")?"var(--color-green)":e.startsWith("finish")||e.startsWith("destroy")?"var(--color-red)":e.startsWith("draw")||e.startsWith("compute")||e.startsWith("create")||e.startsWith("generate")?"var(--color-yellow)":"var(--text-secondary)"}}e.s(["Inspector",0,class extends l{constructor(e={}){super();let{nonce:t=null}=e;this.nonce=t;let i=new g(this,e);i.addEventListener("resize",e=>this.dispatchEvent(e)),i.addEventListener("orientationchange",e=>this.dispatchEvent(e)),i.addEventListener("layoutchange",e=>this.dispatchEvent(e));let n=new W({builtin:!0,icon:'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M14 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M4 6l8 0" /><path d="M16 6l4 0" /><path d="M8 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M4 12l2 0" /><path d="M10 12l10 0" /><path d="M17 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M4 18l11 0" /><path d="M19 18l1 0" /></svg>'});n.hide(),i.addTab(n);let s=new Z;s.hide(),i.addTab(s);let r=new E;i.addTab(r);let a=new L;i.addTab(a);let o=new Q;i.addTab(o);let l=new T;i.addTab(l);let d=new $;i.addTab(d),i.loadLayout(),i.activeTabId||i.setActiveTab(r.id),this.statsData=new Map,this.profiler=i,this.performance=r,this.memory=a,this.console=l,this.parameters=n,this.viewer=s,this.timeline=o,this.settings=d,this.once={},this.extensionsData=new WeakMap,this.previousConsoleFunction=null,this._domObserver=null,this.displayCycle={text:{needsUpdate:!1,duration:.25,time:0},graph:{needsUpdate:!1,duration:.02,time:0},toggleGraph:{needsUpdate:!1,duration:.02,time:0}}}get domElement(){return this.profiler.domElement}isVertical(){return!!this.profiler&&this.profiler.isVertical()}onExtension(e,t){let i=n=>{n.name===e&&(t(n.tab),this.settings.removeEventListener("extensionadded",i))};return this.settings.extensions[e]&&this.settings.extensions[e].loaded?t(this.settings.extensions[e]):this.settings.addEventListener("extensionadded",i),this}hide(){this.profiler.hide()}show(){this.profiler.show()}setVisible(e){return this.domElement.style.display=e?"":"none",this}getVisible(){return"none"!==this.domElement.style.display}getSize(){return this.profiler.getSize()}setActiveTab(e){return this.profiler.setActiveTab(e.id),this}setHorizontalAlign(e){return this.profiler.setHorizontalAlign(e),this}setVerticalAlign(e){return this.profiler.setVerticalAlign(e),this}addTab(e){return this.profiler.addTab(e),this}removeTab(e){return e.dispose(),this.profiler.removeTab(e),this}setActiveExtension(e,t){return this.settings.setActiveExtension(e,t),this}resolveConsoleOnce(e,t){let i=e+t;!0!==this.once[i]&&(this.resolveConsole(e,t),this.once[i]=!0)}resolveConsole(e,t,i=null){switch(e){case"log":this.console.addMessage("info",t),console.log(t);break;case"warn":this.console.addMessage("warn",t),i&&i.isStackTrace?console.warn(i.getError(t)):console.warn(t);break;case"error":this.console.addMessage("error",t),i&&i.isStackTrace?console.error(i.getError(t)):console.error(t)}}setRenderer(e){if(super.setRenderer(e),null!==e){let t=(0,i.ZF)();this.previousConsoleFunction=t,(0,i.Fl)((e,i,...n)=>{t&&t(e,i,...n),this.resolveConsole(e,i,...n)}),this.isAvailable&&((async()=>{!1===e.hasInitialized()&&await e.init(),e.backend.trackTimestamp=!0,!0!==e.hasFeature("timestamp-query")&&this.console.addMessage("error","THREE.Inspector: GPU Timestamp Queries not available.");let t=`THREE.WebGPURenderer: ${i.Tu} [ "`;e.backend.isWebGPUBackend?t+="WebGPU":e.backend.isWebGLBackend&&(t+="WebGL2"),t+='" ]',this.console.addMessage("info",t);let n=this.domElement;null===n.parentElement&&(null!==e.domElement.parentElement?e.domElement.parentElement.appendChild(n):(null!==this._domObserver&&this._domObserver.disconnect(),this._domObserver=new MutationObserver(()=>{e.domElement&&null!==e.domElement.parentElement&&(e.domElement.parentElement.appendChild(n),null!==this._domObserver&&(this._domObserver.disconnect(),this._domObserver=null))}),this._domObserver.observe(document.body||document.documentElement,{childList:!0,subtree:!0})))})(),this.timeline.setRenderer(e))}else this.previousConsoleFunction&&((0,i.Fl)(this.previousConsoleFunction),this.previousConsoleFunction=void 0),null!==this._domObserver&&(this._domObserver.disconnect(),this._domObserver=null),this.profiler.dispose(),this.statsData.clear(),super.dispose();return this}createParameters(e){return!1===this.parameters.isVisible&&this.parameters.show(),this.parameters.createGroup(e)}getStatsData(e){let t=this.statsData.get(e);return void 0===t&&(t={},this.statsData.set(e,t)),t}resolveStats(e){let t=this.getStatsData(e.cid);for(let i of(!0!==t.initialized&&(t.cpu=e.cpu,t.gpu=e.gpu,t.stats=[],t.initialized=!0),t.stats.length>this.maxFrames&&t.stats.shift(),t.stats.push(e),t.cpu=this.getAverageDeltaTime(t,"cpu"),t.gpu=this.getAverageDeltaTime(t,"gpu"),e.children)){this.resolveStats(i);let e=this.getStatsData(i.cid);t.gpu+=e.gpu}t.total=t.cpu+t.gpu}getNodes(){return this.currentNodes}getAverageDeltaTime(e,t,i=this.fps){let n=e.stats,s=0,r=0;for(let e=n.length-1;e>=0&&r<i;e--){let i=n[e][t];i>0&&(s+=i,r++)}return r>0?s/r:0}updateTabs(){for(let e of Object.values(this.profiler.tabs)){let t=this.extensionsData.get(e);void 0===t&&(e.init(this),t={},this.extensionsData.set(e,t)),e.update(this)}}resolveFrame(e){if(this.getFrameById(e.frameId-1)){for(let t of(e.cpu=0,e.gpu=0,e.total=0,e.children)){this.resolveStats(t);let i=this.getStatsData(t.cid);e.cpu+=i.cpu,e.gpu+=i.gpu,e.total+=i.total}e.miscellaneous=e.deltaTime-e.total,e.miscellaneous<0&&(e.miscellaneous=0),this.updateCycle(this.displayCycle.text),this.updateCycle(this.displayCycle.graph),this.updateCycle(this.displayCycle.toggleGraph),this.displayCycle.text.needsUpdate&&(w(this.profiler.toggleButton.querySelector(".fps-counter"),this.fps.toFixed()),this.performance.updateText(this,e),this.memory.updateText(this)),this.displayCycle.toggleGraph.needsUpdate&&this.profiler.toggleGraph&&(this.profiler.toggleGraph.addPoint("fps",this.fps),this.profiler.toggleGraph.update()),this.displayCycle.graph.needsUpdate&&(this.performance.updateGraph(this,e),this.memory.updateGraph(this)),this.displayCycle.text.needsUpdate=!1,this.displayCycle.graph.needsUpdate=!1,this.displayCycle.toggleGraph.needsUpdate=!1}}updateCycle(e){e.time+=this.nodeFrame.deltaTime,e.time>=e.duration&&(e.needsUpdate=!0,e.time=0)}dispose(){super.dispose(),this.setRenderer(null)}}],16332)}]);