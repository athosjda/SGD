/* ==========================================================================
   SGD — Simple Graph Design
   Controlador da Lousa Digital, Interações do Grafo e Navegador de Estados
   ========================================================================== */

(function () {
    'use strict';

    // Estado principal da aplicação
    let isDirected = false;
    let isWeighted = false;
    let lastEdgeWeight = 1;
    let selectedNodeId = null; // Primeiro nó clicado (conectar ou laço no 2º clique)
    let selectedEdgeId = null; // Primeira aresta clicada (editar peso ou excluir no 2º clique)
    let contextNodeId = null;  // Nó aberto no menu de botão direito / toque prolongado
    let contextEdgeId = null;  // Aresta aberta no menu de botão direito / toque prolongado
    let suppressContextCloseUntil = 0;
    let currentToolMode = 'edit'; // 'edit' | 'ink' | 'select' | 'erase'

    let selectedAlgo = 'BFS';
    let matrizEstado = [];
    let currentStep = 0;
    let playTimer = null;
    let playSpeedIndex = 0;

    // Estado do Grafo de Papel (R) e verificação de atribuição de papéis
    let activeBrush = null;        // null = modo normal; string = cor do papel para pintar em G
    let roleSelectedNodeId = null; // Nó selecionado em R para ligar aresta/laço
    let roleSelectedEdgeId = null; // Aresta selecionada em R para excluir no 2º clique
    let roleCheckActive = false;   // Indica se o destaque de verificação está ativo em G

    const ROLE_META = {
        blue: { name: 'Azul', short: 'Az', hex: '#2563eb', border: '#1d4ed8' },
        emerald: { name: 'Verde', short: 'Vd', hex: '#059669', border: '#047857' },
        amber: { name: 'Âmbar', short: 'Am', hex: '#d97706', border: '#b45309' },
        red: { name: 'Vermelho', short: 'Vm', hex: '#dc2626', border: '#b91c1c' },
        violet: { name: 'Roxo', short: 'Rx', hex: '#7c3aed', border: '#6d28d9' },
        default: { name: 'Cinza', short: 'Cz', hex: '#475569', border: '#334155' }
    };
    const ROLE_ORDER = ['blue', 'emerald', 'amber', 'red', 'violet', 'default'];

    const PLAY_SPEEDS = [
        { label: '1×', ms: 900 },
        { label: '2×', ms: 450 },
        { label: '0.5×', ms: 1600 }
    ];

    const ALGO_CATALOG = [
        {
            id: 'BFS',
            category: 'Busca',
            name: 'BFS',
            shortSub: 'Busca em largura',
            desc: 'Explora em camadas (fila FIFO), menor distância em arestas',
            badge: 'O(|V|+|E|)',
            keywords: 'bfs largura breadth first queue fila camadas'
        },
        {
            id: 'DFS',
            category: 'Busca',
            name: 'DFS',
            shortSub: 'Busca em profundidade',
            desc: 'Explora ramos até o fundo (pilha), tempos D e F',
            badge: 'O(|V|+|E|)',
            keywords: 'dfs profundidade depth first stack pilha ciclos tempo'
        },
        {
            id: 'DIJKSTRA',
            category: 'Caminho Mínimo',
            name: 'Dijkstra',
            shortSub: 'Pesos não negativos',
            desc: 'Menor caminho guloso com fila de prioridade (w ≥ 0)',
            badge: 'w ≥ 0',
            keywords: 'dijkstra caminho minimo shortest path guloso prioridade'
        },
        {
            id: 'BELLMAN_FORD',
            category: 'Caminho Mínimo',
            name: 'Bellman-Ford',
            shortSub: 'Pesos negativos e ciclos',
            desc: 'Aceita pesos negativos e detecta ciclos negativos',
            badge: 'w ∈ ℝ',
            keywords: 'bellman ford caminho minimo negativo ciclo relaxamento'
        },
        {
            id: 'PRIM',
            category: 'Árvore Geradora Mínima',
            name: 'Prim',
            shortSub: 'Árvore geradora mínima (AGM)',
            desc: 'Constrói a AGM expandindo a aresta mais leve do corte',
            badge: 'AGM · G',
            keywords: 'prim agm mst arvore geradora minima spanning tree corte minimo'
        },
        {
            id: 'KRUSKAL',
            category: 'Árvore Geradora Mínima',
            name: 'Kruskal',
            shortSub: 'AGM via Union-Find',
            desc: 'Ordena arestas por peso e une componentes sem formar ciclos',
            badge: 'AGM · DSU',
            keywords: 'kruskal agm mst arvore geradora minima floresta union find dsu conjuntos disjuntos'
        },
        {
            id: 'BLOSSOM',
            category: 'Emparelhamento',
            name: 'Edmonds Blossom',
            shortSub: 'Máximo geral',
            desc: 'Contração de flores (ciclos ímpares) e caminhos aumentantes',
            badge: 'O(|V|³)',
            keywords: 'edmonds blossom flor emparelhamento maximo matching ciclo impar aumentante'
        },
        {
            id: 'ROLE',
            category: 'Coloração & Papéis',
            name: 'Atribuição de Papéis',
            shortSub: 'Grafo de Papel R',
            desc: 'Verificação polinomial de p(N_G(v)) = N_R(p(v))',
            badge: 'Grafo R',
            keywords: 'papeis papel role assignment homomorfismo coloracao grafo r'
        }
    ];

    let algoPickerFocusedIndex = -1;

    const ALGO_DESCRIPTIONS = {
        BFS: 'Explora o grafo em camadas usando uma fila (FIFO), encontrando a menor distância em arestas a partir do nó inicial.',
        DFS: 'Explora cada ramo até o fundo usando recursão/pilha (LIFO), registrando tempos de descoberta e finalização.',
        DIJKSTRA: 'Encontra caminhos mínimos a partir da origem s usando fila de prioridade (guloso) com relaxamento de arestas de peso não negativo.',
        BELLMAN_FORD: 'Calcula caminhos mínimos relaxando todas as arestas em até |V|−1 iterações; aceita pesos negativos e detecta ciclos negativos.',
        PRIM: 'Constrói a Árvore Geradora Mínima (AGM) de um grafo não direcionado expandindo, a cada passo, a aresta mais leve que cruza o corte (T, V \\ T).',
        KRUSKAL: 'Constrói a Árvore (ou Floresta) Geradora Mínima ordenando todas as arestas por peso crescente e unindo componentes distintas via Union-Find.',
        BLOSSOM: 'Encontra um emparelhamento de cardinalidade máxima em grafos gerais não direcionados, contraindo ciclos ímpares (flores) para descobrir caminhos aumentantes.',
        ROLE: 'Verificação polinomial de atribuição de papéis: verifica se a coloração atual da lousa G respeita exatamente as vizinhanças do grafo de papel R.'
    };

    const ALGO_FORMULAS = {
        BFS: [
            { label: 'Tempo', tex: 'O(|V| + |E|)', fallback: 'O(|V| + |E|)' },
            { label: 'Distância', tex: 'd[v] \\in \\mathbb{N}_0 \\cup \\{\\infty\\}', fallback: 'd[v] ∈ ℕ₀ ∪ {∞}' }
        ],
        DFS: [
            { label: 'Tempo', tex: 'O(|V| + |E|)', fallback: 'O(|V| + |E|)' },
            { label: 'Parênteses', tex: 'd[v] < f[v]', fallback: 'd[v] < f[v]' }
        ],
        DIJKSTRA: [
            { label: 'Tempo', tex: 'O((|V|+|E|)\\log|V|)', fallback: 'O((|V|+|E|) log |V|)' },
            { label: 'Restrição', tex: 'w(u,v) \\ge 0', fallback: 'w(u,v) ≥ 0' }
        ],
        BELLMAN_FORD: [
            { label: 'Tempo', tex: 'O(|V|\\cdot|E|)', fallback: 'O(|V|·|E|)' },
            { label: 'Pesos', tex: 'w(u,v) \\in \\mathbb{R}', fallback: 'w(u,v) ∈ ℝ' }
        ],
        PRIM: [
            { label: 'Tempo', tex: 'O(|E|\\log|V|)', fallback: 'O(|E| log |V|)' },
            { label: 'Objetivo', tex: '\\min \\sum_{e \\in T} w(e)', fallback: 'min Σ w(e)' }
        ],
        KRUSKAL: [
            { label: 'Tempo', tex: 'O(|E|\\log|E|)', fallback: 'O(|E| log |E|)' },
            { label: 'Estrutura', tex: '\\text{Union-Find (DSU)}', fallback: 'Union-Find (DSU)' }
        ],
        BLOSSOM: [
            { label: 'Tempo', tex: 'O(|V|^3)', fallback: 'O(|V|³)' },
            { label: 'Objetivo', tex: '\\max |M|', fallback: 'max |M|' }
        ],
        ROLE: [
            { label: 'Condição', tex: 'p(N_G(v)) = N_R(p(v))', fallback: 'p(N_G(v)) = N_R(p(v))' },
            { label: 'Verificação', tex: 'O(|V_G| + |E_G|)', fallback: 'O(|V_G| + |E_G|)' }
        ]
    };

    // Referências de DOM
    const dom = {
        body: document.body,
        cyContainer: document.getElementById('cy'),
        inkCanvas: document.getElementById('ink-layer'),
        toolRail: document.getElementById('tool-rail'),
        emptyState: document.getElementById('empty-state'),
        emptyMathBadge: document.getElementById('empty-math-badge'),
        btnLoadDemo: document.getElementById('btn-load-demo'),

        btnPresets: document.getElementById('btn-presets'),
        presetsMenu: document.getElementById('presets-menu'),
        btnToggleDirected: document.getElementById('btn-toggle-directed'),
        btnToggleWeighted: document.getElementById('btn-toggle-weighted'),
        btnClear: document.getElementById('btn-clear'),
        btnExport: document.getElementById('btn-export'),
        btnTheme: document.getElementById('btn-theme'),
        iconMoon: document.getElementById('icon-moon'),
        iconSun: document.getElementById('icon-sun'),
        btnHelp: document.getElementById('btn-help'),
        helpPopover: document.getElementById('help-popover'),
        btnCloseHelp: document.getElementById('btn-close-help'),

        btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
        sidebarActiveDot: document.getElementById('sidebar-active-dot'),
        algoSidebar: document.getElementById('algo-sidebar'),
        btnCloseSidebar: document.getElementById('btn-close-sidebar'),

        algoPicker: document.getElementById('algo-picker'),
        btnAlgoPicker: document.getElementById('btn-algo-picker'),
        algoPickerCat: document.getElementById('algo-picker-cat'),
        algoPickerName: document.getElementById('algo-picker-name'),
        algoPickerSub: document.getElementById('algo-picker-sub'),
        algoPickerMenu: document.getElementById('algo-picker-menu'),
        algoSearchInput: document.getElementById('algo-search-input'),
        algoPickerList: document.getElementById('algo-picker-list'),
        algoHint: document.getElementById('algo-hint'),
        algoFormulaBar: document.getElementById('algo-formula-bar'),
        weightedAlgoNote: document.getElementById('weighted-algo-note'),
        legendWhiteLabel: document.getElementById('legend-white-label'),
        legendGrayLabel: document.getElementById('legend-gray-label'),
        legendBlackLabel: document.getElementById('legend-black-label'),
        legendTreeLabel: document.getElementById('legend-tree-label'),
        legendCycleLabel: document.getElementById('legend-cycle-label'),
        legendCross: document.getElementById('legend-cross'),
        legendPath: document.getElementById('legend-path'),
        legendNegCycle: document.getElementById('legend-neg-cycle'),
        traversalConfig: document.getElementById('traversal-config'),
        startNodeWrap: document.getElementById('start-node-wrap'),
        nodeSelect: document.getElementById('node'),
        targetNodeRow: document.getElementById('target-node-row'),
        nodeTargetSelect: document.getElementById('node-target'),
        btnRunAlgo: document.getElementById('btn-run-algo'),
        btnResetColor: document.getElementById('btn-reset-color'),
        algoEmptyHint: document.getElementById('algo-empty-hint'),
        algoResults: document.getElementById('algo-results'),

        rolePanel: document.getElementById('role-panel'),
        rolePresetSelect: document.getElementById('role-preset-select'),
        rolePalette: document.getElementById('role-palette'),
        cyRoleContainer: document.getElementById('cy-role'),
        roleCanvasEmpty: document.getElementById('role-canvas-empty'),
        roleBrushStatus: document.getElementById('role-brush-status'),
        roleBrushBar: document.getElementById('role-brush-bar'),
        chkRoleSurjective: document.getElementById('chk-role-surjective'),
        roleSurjMath: document.getElementById('role-surj-math'),
        btnVerifyRoles: document.getElementById('btn-verify-roles'),
        btnClearRoleCheck: document.getElementById('btn-clear-role-check'),
        roleResults: document.getElementById('role-results'),
        roleVerdict: document.getElementById('role-verdict'),
        roleTableHead: document.getElementById('role-table-head'),
        roleTableBody: document.getElementById('role-table-body'),
        algoRunningTag: document.getElementById('algo-running-tag'),
        stepBadge: document.getElementById('step-badge'),
        stepSlider: document.getElementById('step-slider'),
        btnStepFirst: document.getElementById('btn-step-first'),
        btnStepPrev: document.getElementById('btn-step-prev'),
        btnStepPlay: document.getElementById('btn-step-play'),
        iconPlay: document.getElementById('icon-play'),
        iconPause: document.getElementById('icon-pause'),
        btnStepNext: document.getElementById('btn-step-next'),
        btnStepLast: document.getElementById('btn-step-last'),
        btnPlaySpeed: document.getElementById('btn-play-speed'),
        stepDescription: document.getElementById('step-description'),
        dsLabel: document.getElementById('ds-label'),
        dsOrderHint: document.getElementById('ds-order-hint'),
        dsItems: document.getElementById('ds-items'),
        tableHead: document.getElementById('algo-table-head'),
        tableBody: document.getElementById('algo-table-body'),

        contextMenu: document.getElementById('optionsNode'),
        contextNodeTitle: document.getElementById('context-node-title'),
        btnCloseContext: document.getElementById('btn-close-context'),
        colorSwatches: document.getElementById('color-swatches'),
        btnContextStart: document.getElementById('btn-context-start'),
        btnContextDelete: document.getElementById('btn-context-delete'),

        edgeContextMenu: document.getElementById('optionsEdge'),
        contextEdgeTitle: document.getElementById('context-edge-title'),
        btnCloseEdgeContext: document.getElementById('btn-close-edge-context'),
        edgeWeightInput: document.getElementById('edge-weight-input'),
        btnSaveEdgeWeight: document.getElementById('btn-save-edge-weight'),
        weightQuickChips: document.getElementById('weight-quick-chips'),
        btnEdgeReverse: document.getElementById('btn-edge-reverse'),
        btnEdgeDelete: document.getElementById('btn-edge-delete'),

        btnZoomOut: document.getElementById('btn-zoom-out'),
        btnZoomIn: document.getElementById('btn-zoom-in'),
        btnZoomFit: document.getElementById('btn-zoom-fit'),
        zoomLevel: document.getElementById('zoom-level'),
        graphStats: document.getElementById('graph-stats'),

        statusPill: document.getElementById('status-pill'),
        statusText: document.getElementById('status-text'),
        statusEdgeTools: document.getElementById('status-edge-tools'),
        statusWeightInput: document.getElementById('status-weight-input'),
        btnStatusWeightSave: document.getElementById('btn-status-weight-save'),
        btnStatusReverse: document.getElementById('btn-status-reverse'),
        statusSubgraphTools: document.getElementById('status-subgraph-tools'),
        btnDeleteSubgraph: document.getElementById('btn-delete-subgraph'),
        btnCancelSelection: document.getElementById('btn-cancel-selection'),
        toast: document.getElementById('toast')
    };

    // =========================================================================
    // Tema e Estilos do Cytoscape
    // =========================================================================

    function buildCyStyle(theme) {
        const isDark = theme === 'dark';

        return [
            {
                selector: 'node',
                style: {
                    'width': 44,
                    'height': 44,
                    'background-color': isDark ? '#1e293b' : '#ffffff',
                    'border-width': 2.5,
                    'border-color': isDark ? '#64748b' : '#475569',
                    'label': 'data(id)',
                    'color': isDark ? '#f8fafc' : '#0f172a',
                    'font-family': 'JetBrains Mono, monospace',
                    'font-size': 14,
                    'font-weight': 600,
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'overlay-opacity': 0
                }
            },
            // Cores customizadas pelo usuário (via menu de botão direito)
            {
                selector: 'node.color-blue',
                style: {
                    'background-color': '#2563eb',
                    'border-color': '#1d4ed8',
                    'color': '#ffffff'
                }
            },
            {
                selector: 'node.color-emerald',
                style: {
                    'background-color': '#059669',
                    'border-color': '#047857',
                    'color': '#ffffff'
                }
            },
            {
                selector: 'node.color-amber',
                style: {
                    'background-color': '#d97706',
                    'border-color': '#b45309',
                    'color': '#ffffff'
                }
            },
            {
                selector: 'node.color-red',
                style: {
                    'background-color': '#dc2626',
                    'border-color': '#b91c1c',
                    'color': '#ffffff'
                }
            },
            {
                selector: 'node.color-violet',
                style: {
                    'background-color': '#7c3aed',
                    'border-color': '#6d28d9',
                    'color': '#ffffff'
                }
            },
            // Estados semânticos dos algoritmos (têm precedência durante simulação)
            {
                selector: 'node.algo-branco',
                style: {
                    'background-color': isDark ? '#0f172a' : '#ffffff',
                    'border-color': isDark ? '#475569' : '#94a3b8',
                    'border-width': 2.5,
                    'color': isDark ? '#cbd5e1' : '#475569'
                }
            },
            {
                selector: 'node.algo-cinza',
                style: {
                    'background-color': isDark ? '#78350f' : '#fef3c7',
                    'border-color': '#f59e0b',
                    'border-width': 3,
                    'color': isDark ? '#fef3c7' : '#92400e'
                }
            },
            {
                selector: 'node.algo-preto',
                style: {
                    'background-color': isDark ? '#4f46e5' : '#1e293b',
                    'border-color': isDark ? '#818cf8' : '#0f172a',
                    'border-width': 3,
                    'color': '#ffffff'
                }
            },
            {
                selector: 'node.algo-active',
                style: {
                    'width': 52,
                    'height': 52,
                    'border-color': '#3b82f6',
                    'border-width': 4.5,
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'node.algo-path',
                style: {
                    'background-color': '#2563eb',
                    'border-color': '#1d4ed8',
                    'border-width': 4,
                    'color': '#ffffff',
                    'width': 50,
                    'height': 50
                }
            },
            {
                selector: 'node.algo-neg-cycle',
                style: {
                    'background-color': '#dc2626',
                    'border-color': '#991b1b',
                    'border-width': 4.5,
                    'color': '#ffffff',
                    'width': 50,
                    'height': 50
                }
            },
            {
                selector: 'node.algo-blossom',
                style: {
                    'background-color': '#7c3aed',
                    'border-color': '#c4b5fd',
                    'border-width': 4.5,
                    'color': '#ffffff',
                    'width': 50,
                    'height': 50
                }
            },
            // Verificação de Atribuição de Papéis em G
            {
                selector: 'node.role-valid',
                style: {
                    'border-color': '#10b981',
                    'border-width': 6,
                    'border-style': 'double'
                }
            },
            {
                selector: 'node.role-invalid',
                style: {
                    'border-color': '#ef4444',
                    'border-width': 6,
                    'border-style': 'dashed'
                }
            },
            {
                selector: 'node.role-focus',
                style: {
                    'width': 54,
                    'height': 54
                }
            },
            // Seleção de interação na lousa
            {
                selector: 'node.selected-link',
                style: {
                    'width': 50,
                    'height': 50,
                    'border-color': '#2563eb',
                    'border-width': 4.5,
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'node.lasso-selected',
                style: {
                    'border-color': '#2563eb',
                    'border-width': 4.5,
                    'border-style': 'dashed',
                    'width': 48,
                    'height': 48
                }
            },
            // Arestas / Arcos
            {
                selector: 'edge',
                style: {
                    'width': 2.6,
                    'line-color': isDark ? '#475569' : '#94a3b8',
                    'target-arrow-shape': isDirected ? 'triangle' : 'none',
                    'target-arrow-color': isDark ? '#475569' : '#94a3b8',
                    'arrow-scale': 1.08,
                    'curve-style': 'bezier',
                    'loop-direction': '-45deg',
                    'loop-sweep': '55deg',
                    'control-point-step-size': 48,
                    'label': isWeighted ? 'data(weight)' : '',
                    'font-family': 'JetBrains Mono, monospace',
                    'font-size': 12,
                    'font-weight': 600,
                    'color': isDark ? '#f8fafc' : '#0f172a',
                    'text-background-color': isDark ? '#111827' : '#ffffff',
                    'text-background-opacity': isWeighted ? 0.94 : 0,
                    'text-background-shape': 'roundrectangle',
                    'text-background-padding': '3px',
                    'text-border-width': isWeighted ? 1 : 0,
                    'text-border-color': isDark ? '#334155' : '#cbd5e1',
                    'edge-text-rotation': 'none',
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'edge.edge-selected',
                style: {
                    'line-color': '#dc2626',
                    'target-arrow-color': '#dc2626',
                    'width': 4,
                    'overlay-color': '#dc2626',
                    'overlay-padding': 5,
                    'overlay-opacity': 0.16
                }
            },
            {
                selector: 'edge.lasso-edge-selected',
                style: {
                    'line-color': '#2563eb',
                    'target-arrow-color': '#2563eb',
                    'width': 3.6
                }
            },
            {
                selector: 'edge.edge-tree',
                style: {
                    'line-color': '#10b981',
                    'target-arrow-color': '#10b981',
                    'width': 4,
                    'line-style': 'solid'
                }
            },
            {
                selector: 'edge.edge-cycle',
                style: {
                    'line-color': '#f59e0b',
                    'target-arrow-color': '#f59e0b',
                    'width': 3.2,
                    'line-style': 'dashed'
                }
            },
            {
                selector: 'edge.edge-cross',
                style: {
                    'line-color': '#8b5cf6',
                    'target-arrow-color': '#8b5cf6',
                    'width': 3,
                    'line-style': 'dotted'
                }
            },
            {
                selector: 'edge.edge-active',
                style: {
                    'width': 5.2,
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'edge.edge-path',
                style: {
                    'line-color': '#2563eb',
                    'target-arrow-color': '#2563eb',
                    'width': 5.2,
                    'line-style': 'solid'
                }
            },
            {
                selector: 'edge.edge-neg-cycle',
                style: {
                    'line-color': '#dc2626',
                    'target-arrow-color': '#dc2626',
                    'width': 4.8,
                    'line-style': 'dashed'
                }
            },
            {
                selector: 'edge.role-forbidden',
                style: {
                    'line-color': '#dc2626',
                    'target-arrow-color': '#dc2626',
                    'width': 3.6,
                    'line-style': 'dashed'
                }
            }
        ];
    }

    const cy = cytoscape({
        container: dom.cyContainer,
        elements: [],
        style: buildCyStyle('light'),
        minZoom: 0.35,
        maxZoom: 2.5,
        wheelSensitivity: 0.25,
        selectionType: 'single'
    });

    // Impede o menu nativo do navegador sobre a lousa para o botão direito e toque prolongado
    dom.cyContainer.addEventListener('contextmenu', function (e) {
        e.preventDefault();
    });

    // Instâncias dos módulos de desenho, edição de grafos e entrada Pointer Events
    const inkLayer = new window.SGD.InkLayer(dom.inkCanvas);
    const editor = new window.SGD.GraphEditor(cy, {
        isDirected: () => isDirected,
        getDefaultWeight: () => lastEdgeWeight,
        onBeforeMutate: () => invalidateSimulationIfRunning(),
        onSyncUI: () => syncGraphUI(),
        onToast: (msg) => showToast(msg),
        onSubgraphChange: () => updateStatusBar()
    });

    const pointerInput = new window.SGD.PointerInput(
        dom.cyContainer,
        editor,
        inkLayer,
        window.SGD.GestureRecognizer,
        {
            isRoleBrushActive: () => activeBrush !== null,
            onPointerStart: () => {
                closeContextMenu();
                closePopovers();
                closeAlgoPicker();
            },
            onOpenNodeContext: (nodeId, pt) => {
                suppressContextCloseUntil = performance.now() + 650;
                openNodeContextMenu(nodeId, pt);
            },
            onOpenEdgeContext: (edgeId, pt) => {
                suppressContextCloseUntil = performance.now() + 650;
                openEdgeContextMenu(edgeId, pt, true);
            },
            onLongPressRelease: () => {
                suppressContextCloseUntil = performance.now() + 450;
            },
            onTapNodeFallback: (nodeId) => handleNodeTapById(nodeId),
            onToast: (msg) => showToast(msg)
        }
    );

    // =========================================================================
    // Renderização Matemática (KaTeX / Latin Modern Math) e Utilitários de UI
    // =========================================================================

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function renderMath(tex, fallback) {
        if (window.katex && typeof window.katex.renderToString === 'function') {
            try {
                return window.katex.renderToString(tex, {
                    throwOnError: false,
                    displayMode: false
                });
            } catch (_) {
                // Usa fallback se houver erro
            }
        }
        return escapeHtml(fallback !== undefined ? fallback : tex);
    }

    function formatMathText(text) {
        // Suporta $formula$ (KaTeX) e `codigo` (JetBrains Mono)
        const parts = String(text).split(/(\$[^$]+\$|`[^`]+`)/g);
        return parts.map((part) => {
            if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
                const tex = part.slice(1, -1);
                return renderMath(tex, tex);
            }
            if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
                return `<code class="inline-code">${escapeHtml(part.slice(1, -1))}</code>`;
            }
            return escapeHtml(part);
        }).join('');
    }

    function renderAlgoFormulas(algo) {
        const items = ALGO_FORMULAS[algo] || [];
        dom.algoFormulaBar.innerHTML = items.map((item) => `
            <span class="formula-chip">
                <span>${escapeHtml(item.label)}:</span>
                ${renderMath(item.tex, item.fallback)}
            </span>
        `).join('');
    }

    function renderStaticMath() {
        if (dom.emptyMathBadge) {
            let tex = 'G = (V, E)';
            if (isDirected && isWeighted) tex = 'D = (V, A, w)';
            else if (isDirected) tex = 'D = (V, A)';
            else if (isWeighted) tex = 'G = (V, E, w)';
            dom.emptyMathBadge.innerHTML = renderMath(tex, tex);
        }
        if (dom.roleSurjMath) {
            dom.roleSurjMath.innerHTML = renderMath('p(V_G) = V_R', 'p(V_G) = V_R');
        }
        renderAlgoFormulas(selectedAlgo);
        if (matrizEstado.length > 0 && selectedAlgo !== 'ROLE') {
            renderStep(currentStep);
        }
    }

    let toastTimer = null;
    function showToast(message) {
        dom.toast.textContent = message;
        dom.toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            dom.toast.hidden = true;
        }, 2400);
    }

    function getSortedNodeIds() {
        return cy.nodes().map((n) => n.id()).sort((a, b) => Number(a) - Number(b));
    }

    function findEdgeId(u, v) {
        return editor.findEdgeId(u, v);
    }

    function getEdgeWeight(edgeId) {
        const edge = cy.$id(edgeId);
        if (!edge.length) return 1;
        const w = edge.data('weight');
        return w !== undefined && w !== null ? w : 1;
    }

    function makeListaAdj() {
        const adj = {};
        const nodeIds = getSortedNodeIds();

        nodeIds.forEach((id) => {
            adj[id] = [];
        });

        cy.edges().forEach((edge) => {
            const s = edge.source().id();
            const t = edge.target().id();
            if (adj[s] && !adj[s].includes(t)) adj[s].push(t);
            if (!isDirected && adj[t] && !adj[t].includes(s)) adj[t].push(s);
        });

        nodeIds.forEach((id) => {
            adj[id].sort((a, b) => Number(a) - Number(b));
        });

        return { adj, nodeIds };
    }

    function clearSelection() {
        if (selectedNodeId !== null) {
            cy.$id(selectedNodeId).removeClass('selected-link');
            selectedNodeId = null;
        }
        if (selectedEdgeId !== null) {
            cy.$id(selectedEdgeId).removeClass('edge-selected');
            selectedEdgeId = null;
        }
        updateStatusBar();
    }

    function updateStatusBar() {
        dom.statusPill.classList.remove('is-linking', 'is-deleting');
        dom.statusEdgeTools.hidden = true;
        dom.statusSubgraphTools.hidden = true;
        dom.btnStatusReverse.hidden = true;

        if (activeBrush !== null) {
            const meta = ROLE_META[activeBrush] || ROLE_META.default;
            dom.statusPill.classList.add('is-linking');
            dom.statusText.textContent = `Pincel ativo: ${meta.name} · Clique nos nós da lousa G para pintar`;
            dom.btnCancelSelection.hidden = false;
            return;
        }

        const subIds = editor.getSelectedSubgraphIds();
        if (subIds.length > 0) {
            dom.statusPill.classList.add('is-linking');
            dom.statusText.textContent = `${subIds.length} ${subIds.length === 1 ? 'nó selecionado' : 'nós selecionados'} · Arraste para mover em bloco`;
            dom.statusSubgraphTools.hidden = false;
            dom.btnCancelSelection.hidden = false;
            return;
        }

        if (selectedNodeId !== null) {
            const edgeNoun = isDirected ? 'arco' : 'aresta';
            dom.statusPill.classList.add('is-linking');
            dom.statusText.textContent = `Nó ${selectedNodeId} selecionado · Clique em outro nó para ${edgeNoun}, ou novamente em ${selectedNodeId} para laço`;
            dom.btnCancelSelection.hidden = false;
        } else if (selectedEdgeId !== null) {
            const edge = cy.$id(selectedEdgeId);
            const isLoop = edge.length && edge.source().id() === edge.target().id();
            const sep = isDirected ? ' → ' : '–';
            const label = edge.length
                ? (isLoop ? `(${edge.source().id()})` : `(${edge.source().id()}${sep}${edge.target().id()})`)
                : '';
            const noun = isLoop ? 'Laço' : (isDirected ? 'Arco' : 'Aresta');
            dom.statusPill.classList.add('is-deleting');
            dom.statusText.textContent = `${noun} ${label} · 2º clique exclui`;

            if (edge.length) {
                dom.statusWeightInput.value = String(getEdgeWeight(selectedEdgeId));
                dom.statusEdgeTools.hidden = false;
                dom.btnStatusReverse.hidden = !(isDirected && !isLoop);
            }
            dom.btnCancelSelection.hidden = false;
        } else if (currentToolMode === 'ink') {
            dom.statusText.textContent = 'Modo Traço · Círculo: vértice · Linha A → B: aresta · Curva no nó: laço';
            dom.btnCancelSelection.hidden = true;
        } else if (currentToolMode === 'select') {
            dom.statusText.textContent = 'Modo Seleção · Contorne vértices (laço) ou arraste nós para mover';
            dom.btnCancelSelection.hidden = true;
        } else if (currentToolMode === 'erase') {
            dom.statusPill.classList.add('is-deleting');
            dom.statusText.textContent = 'Modo Exclusão · Desenhe um X sobre um vértice ou aresta para remover';
            dom.btnCancelSelection.hidden = true;
        } else {
            const edgeNoun = isDirected ? 'arco' : 'aresta';
            dom.statusText.textContent = `1 clique: nó · A → B: ${edgeNoun} · 2× nó: laço · Segurar / dir.: menu`;
            dom.btnCancelSelection.hidden = true;
        }
    }

    function setToolMode(mode) {
        if (!['edit', 'ink', 'select', 'erase'].includes(mode)) return;
        currentToolMode = mode;
        dom.body.dataset.tool = mode;
        pointerInput.setToolMode(mode);

        dom.toolRail.querySelectorAll('.tool-btn').forEach((btn) => {
            const active = btn.dataset.tool === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });

        if (mode !== 'select') {
            editor.clearSubgraphSelection(false);
        }
        clearSelection();
        updateStatusBar();
    }

    function syncGraphUI() {
        const nodeIds = getSortedNodeIds();
        const edgeCount = cy.edges().length;
        const edgeWord = isDirected
            ? (edgeCount === 1 ? 'arco' : 'arcos')
            : (edgeCount === 1 ? 'aresta' : 'arestas');

        dom.emptyState.hidden = nodeIds.length > 0;
        dom.graphStats.textContent = `${nodeIds.length} ${nodeIds.length === 1 ? 'nó' : 'nós'} · ${edgeCount} ${edgeWord}`;

        // Atualiza o seletor de nó inicial e destino preservando escolhas se ainda existirem
        const previousVal = dom.nodeSelect.value;
        const previousTargetVal = dom.nodeTargetSelect.value;
        dom.nodeSelect.innerHTML = '';
        dom.nodeTargetSelect.innerHTML = '';

        const allOpt = document.createElement('option');
        allOpt.value = '';
        allOpt.textContent = 'Todos (árvore de caminhos mínimos)';
        dom.nodeTargetSelect.appendChild(allOpt);

        if (nodeIds.length === 0) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = 'Nenhum nó na lousa';
            dom.nodeSelect.appendChild(opt);
            dom.nodeSelect.disabled = true;
            dom.nodeTargetSelect.disabled = true;
            dom.btnRunAlgo.disabled = true;
        } else {
            nodeIds.forEach((id) => {
                const opt = document.createElement('option');
                opt.value = id;
                opt.textContent = `Nó ${id}`;
                dom.nodeSelect.appendChild(opt);

                const targetOpt = document.createElement('option');
                targetOpt.value = id;
                targetOpt.textContent = `Nó ${id}`;
                dom.nodeTargetSelect.appendChild(targetOpt);
            });
            dom.nodeSelect.disabled = false;
            dom.nodeTargetSelect.disabled = false;
            dom.btnRunAlgo.disabled = false;

            if (previousVal && nodeIds.includes(previousVal)) {
                dom.nodeSelect.value = previousVal;
            } else {
                dom.nodeSelect.value = nodeIds[0];
            }

            if (previousTargetVal && nodeIds.includes(previousTargetVal)) {
                dom.nodeTargetSelect.value = previousTargetVal;
            } else {
                dom.nodeTargetSelect.value = '';
            }
        }
    }

    function updateZoomLabel() {
        dom.zoomLevel.textContent = `${Math.round(cy.zoom() * 100)}%`;
    }

    function closeContextMenu() {
        dom.contextMenu.hidden = true;
        contextNodeId = null;
        dom.edgeContextMenu.hidden = true;
        contextEdgeId = null;
    }

    function updateWeightedAlgoNotice() {
        if (selectedAlgo === 'ROLE') {
            dom.weightedAlgoNote.hidden = true;
            return;
        }
        if (selectedAlgo === 'BLOSSOM') {
            if (isDirected) {
                dom.weightedAlgoNote.textContent = 'O algoritmo de Edmonds Blossom requer um grafo não direcionado. Desative o modo Direcionado na barra superior.';
                dom.weightedAlgoNote.hidden = false;
            } else if (isWeighted) {
                dom.weightedAlgoNote.textContent = 'Grafo ponderado ativo: Edmonds Blossom maximiza a cardinalidade |M| (quantidade de arestas emparelhadas), ignorando pesos.';
                dom.weightedAlgoNote.hidden = false;
            } else {
                dom.weightedAlgoNote.hidden = true;
            }
            return;
        }
        if (selectedAlgo === 'PRIM' || selectedAlgo === 'KRUSKAL') {
            const name = selectedAlgo === 'PRIM' ? 'Prim' : 'Kruskal';
            if (isDirected) {
                dom.weightedAlgoNote.textContent = `O algoritmo de ${name} requer um grafo não direcionado. Desative o modo Direcionado na barra superior para calcular a AGM.`;
                dom.weightedAlgoNote.hidden = false;
            } else if (!isWeighted) {
                dom.weightedAlgoNote.textContent = `Modo não ponderado: ${name} considerará peso w = 1 em todas as arestas. Ative Ponderado na barra superior para editar pesos.`;
                dom.weightedAlgoNote.hidden = false;
            } else {
                dom.weightedAlgoNote.hidden = true;
            }
            return;
        }
        if (selectedAlgo === 'DIJKSTRA' || selectedAlgo === 'BELLMAN_FORD') {
            const name = selectedAlgo === 'DIJKSTRA' ? 'Dijkstra' : 'Bellman-Ford';
            if (!isWeighted) {
                dom.weightedAlgoNote.textContent = `Modo não ponderado: ${name} considerará peso w = 1 em todas as arestas. Ative Ponderado na barra superior para editar pesos.`;
                dom.weightedAlgoNote.hidden = false;
            } else {
                dom.weightedAlgoNote.hidden = true;
            }
            return;
        }
        if (isWeighted) {
            dom.weightedAlgoNote.textContent = 'Grafo ponderado ativo: BFS e DFS percorrem a topologia sem otimizar pelos pesos das arestas.';
            dom.weightedAlgoNote.hidden = false;
        } else {
            dom.weightedAlgoNote.hidden = true;
        }
    }

    function syncGraphModeUI() {
        dom.btnToggleDirected.classList.toggle('is-active', isDirected);
        dom.btnToggleDirected.setAttribute('aria-pressed', isDirected ? 'true' : 'false');

        dom.btnToggleWeighted.classList.toggle('is-active', isWeighted);
        dom.btnToggleWeighted.setAttribute('aria-pressed', isWeighted ? 'true' : 'false');

        updateWeightedAlgoNotice();
        const runningAlgo = matrizEstado.length > 0 ? matrizEstado[0].algorithm : null;
        dom.legendCross.hidden = !isDirected || runningAlgo === 'DIJKSTRA' || runningAlgo === 'BELLMAN_FORD';

        const currentTheme = dom.body.dataset.theme || 'light';
        cy.style(buildCyStyle(currentTheme));
        if (typeof cyRole !== 'undefined' && cyRole) {
            cyRole.style(buildRoleCyStyle(currentTheme));
        }
        renderStaticMath();
        syncGraphUI();
        updateStatusBar();
    }

    function setDirectedMode(nextDirected, silent) {
        if (isDirected === nextDirected) return;

        invalidateSimulationIfRunning();
        clearSelection();
        closeContextMenu();
        isDirected = nextDirected;

        let mergedCount = 0;
        if (!isDirected) {
            // Ao voltar para não direcionado, remove arcos antiparalelos duplicados
            const seenPairs = new Set();
            const toRemove = [];
            cy.edges().forEach((edge) => {
                const s = edge.source().id();
                const t = edge.target().id();
                const key = Number(s) <= Number(t) ? `${s}::${t}` : `${t}::${s}`;
                if (seenPairs.has(key)) {
                    toRemove.push(edge);
                } else {
                    seenPairs.add(key);
                }
            });
            toRemove.forEach((edge) => {
                cy.remove(edge);
                mergedCount++;
            });
        }

        syncGraphModeUI();
        if (!silent) {
            if (isDirected) {
                showToast('Modo direcionado (dígrafo) ativado.');
            } else if (mergedCount > 0) {
                showToast(`Modo não direcionado ativado (${mergedCount} arco(s) inverso(s) unificado(s)).`);
            } else {
                showToast('Modo não direcionado ativado.');
            }
        }
    }

    function setWeightedMode(nextWeighted, silent) {
        if (isWeighted === nextWeighted) return;

        isWeighted = nextWeighted;
        cy.edges().forEach((edge) => {
            if (edge.data('weight') === undefined || edge.data('weight') === null) {
                edge.data('weight', 1);
            }
        });

        syncGraphModeUI();
        if (!silent) {
            showToast(isWeighted
                ? 'Modo ponderado ativado · Clique direito na aresta para editar o peso.'
                : 'Modo não ponderado ativado.');
        }
    }

    function updateEdgeWeight(edgeId, rawValue) {
        const edge = cy.$id(edgeId);
        if (!edge.length) return false;

        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) {
            showToast('Informe um valor numérico válido para o peso.');
            return false;
        }

        invalidateSimulationIfRunning();
        edge.data('weight', parsed);
        lastEdgeWeight = parsed;

        if (!isWeighted) {
            isWeighted = true;
            syncGraphModeUI();
        } else {
            updateStatusBar();
        }
        showToast(`Peso atualizado para ${parsed}.`);
        return true;
    }

    function reverseEdge(edgeId) {
        if (!isDirected) return false;
        const edge = cy.$id(edgeId);
        if (!edge.length) return false;

        const s = edge.source().id();
        const t = edge.target().id();
        if (s === t) return false;

        const reverseExisting = findEdgeId(t, s);
        if (reverseExisting) {
            showToast(`Já existe o arco inverso (${t} → ${s}).`);
            return false;
        }

        const weight = getEdgeWeight(edgeId);
        invalidateSimulationIfRunning();
        const wasSelected = selectedEdgeId === edgeId;
        cy.remove(edge);

        const newId = `e-${t}-${s}`;
        const added = cy.add({
            group: 'edges',
            data: { id: newId, source: t, target: s, weight: weight }
        });

        if (wasSelected) {
            selectedEdgeId = newId;
            added.addClass('edge-selected');
        }
        syncGraphUI();
        updateStatusBar();
        showToast(`Arco invertido para ${t} → ${s}.`);
        return true;
    }

    function closePopovers() {
        dom.presetsMenu.hidden = true;
        dom.btnPresets.setAttribute('aria-expanded', 'false');
        dom.helpPopover.hidden = true;
        dom.btnHelp.setAttribute('aria-expanded', 'false');
        dom.btnHelp.classList.remove('is-active');
    }

    function invalidateSimulationIfRunning() {
        if (matrizEstado.length > 0) {
            stopAutoPlay();
            matrizEstado = [];
            currentStep = 0;
            clearAlgorithmClasses();
            dom.algoResults.hidden = true;
            dom.algoEmptyHint.hidden = selectedAlgo === 'ROLE';
            dom.sidebarActiveDot.hidden = true;
        }
        if (roleCheckActive) {
            clearRoleVerification(true);
        }
    }

    // =========================================================================
    // Interações da Lousa Digital (Mouse + Toque + Caneta via GraphEditor)
    // =========================================================================

    function handleNodeTapById(clickedId) {
        const node = cy.$id(clickedId);
        if (!node.length) return;

        // Se o pincel de papéis estiver ativo, 1 clique pinta o nó diretamente
        if (activeBrush !== null) {
            applyNodeColor(node, activeBrush);
            if (roleCheckActive) {
                runRoleVerification(true);
            }
            return;
        }

        if (selectedEdgeId !== null) {
            cy.$id(selectedEdgeId).removeClass('edge-selected');
            selectedEdgeId = null;
        }

        if (selectedNodeId === null) {
            selectedNodeId = clickedId;
            node.addClass('selected-link');
            updateStatusBar();
            return;
        }

        editor.createEdge(selectedNodeId, clickedId, lastEdgeWeight);
        clearSelection();
    }

    function openNodeContextMenu(nodeId, renderedPos) {
        closePopovers();
        closeContextMenu();
        clearSelection();

        const node = cy.$id(nodeId);
        if (!node.length) return;

        contextNodeId = node.id();
        dom.contextNodeTitle.textContent = `Nó #${contextNodeId}`;

        const currentColor = node.data('customColor') || 'default';
        dom.colorSwatches.querySelectorAll('.swatch').forEach((btn) => {
            btn.classList.toggle('is-selected', btn.dataset.color === currentColor);
        });

        const rendered = renderedPos || node.renderedPosition() || { x: 160, y: 160 };
        const rect = dom.cyContainer.getBoundingClientRect();
        const menuW = 224;
        const menuH = 196;
        const rawX = rect.left + rendered.x + 12;
        const rawY = rect.top + rendered.y + 12;

        const left = Math.max(12, Math.min(rawX, rect.right - menuW - 12));
        const top = Math.max(12, Math.min(rawY, rect.bottom - menuH - 12));

        dom.contextMenu.style.left = `${left}px`;
        dom.contextMenu.style.top = `${top}px`;
        dom.contextMenu.hidden = false;
    }

    function openEdgeContextMenu(edgeId, renderedPos, fromTouchOrPen) {
        closePopovers();
        closeContextMenu();
        clearSelection();

        const edge = cy.$id(edgeId);
        if (!edge.length) return;

        contextEdgeId = edge.id();

        const s = edge.source().id();
        const t = edge.target().id();
        const isLoop = s === t;
        const sep = isDirected ? ' → ' : '–';

        dom.contextEdgeTitle.textContent = isLoop
            ? `Laço (${s})`
            : `${isDirected ? 'Arco' : 'Aresta'} ${s}${sep}${t}`;
        dom.edgeWeightInput.value = String(getEdgeWeight(contextEdgeId));
        dom.btnEdgeReverse.hidden = !(isDirected && !isLoop);
        dom.btnEdgeDelete.lastChild.textContent = isLoop
            ? ' Excluir laço'
            : (isDirected ? ' Excluir arco' : ' Excluir aresta');

        const rendered = renderedPos || (typeof edge.renderedMidpoint === 'function' ? edge.renderedMidpoint() : { x: 180, y: 180 });
        const rect = dom.cyContainer.getBoundingClientRect();
        const menuW = 244;
        const menuH = isDirected && !isLoop ? 226 : 192;
        const rawX = rect.left + rendered.x + 12;
        const rawY = rect.top + rendered.y + 12;

        const left = Math.max(12, Math.min(rawX, rect.right - menuW - 12));
        const top = Math.max(12, Math.min(rawY, rect.bottom - menuH - 12));

        dom.edgeContextMenu.style.left = `${left}px`;
        dom.edgeContextMenu.style.top = `${top}px`;
        dom.edgeContextMenu.hidden = false;

        if (!fromTouchOrPen) {
            dom.edgeWeightInput.focus();
            dom.edgeWeightInput.select();
        }
    }

    // 1 clique na área vazia da tela (modo Editar) -> cria nó
    cy.on('tap', function (event) {
        if (editor.isCyTapSuppressed()) return;
        closeContextMenu();
        closePopovers();

        if (event.target === cy) {
            if (currentToolMode !== 'edit') {
                editor.clearSubgraphSelection(false);
                return;
            }
            if (selectedNodeId !== null || selectedEdgeId !== null) {
                clearSelection();
            }
            editor.createNodeAtModel(event.position.x, event.position.y);
        }
    });

    // Clique em nó (modo Editar) -> seleciona, liga A->B ou cria laço A->A
    cy.on('tap', 'node', function (evt) {
        if (editor.isCyTapSuppressed()) return;
        closeContextMenu();
        closePopovers();

        if (currentToolMode === 'select' && activeBrush === null) {
            // No modo Seleção, tocar num nó o seleciona (ou limpa seleção múltipla)
            const clickedId = evt.target.id();
            editor.selectSubgraph([clickedId]);
            return;
        }

        if (currentToolMode !== 'edit' && activeBrush === null) return;
        handleNodeTapById(evt.target.id());
    });

    // 2 cliques na aresta (modo Editar) -> deleta aresta
    cy.on('tap', 'edge', function (evt) {
        if (editor.isCyTapSuppressed()) return;
        if (currentToolMode !== 'edit') return;
        closeContextMenu();
        closePopovers();

        const edge = evt.target;
        const clickedEdgeId = edge.id();

        if (selectedNodeId !== null) {
            cy.$id(selectedNodeId).removeClass('selected-link');
            selectedNodeId = null;
        }

        if (selectedEdgeId === clickedEdgeId) {
            editor.removeEdge(clickedEdgeId);
            selectedEdgeId = null;
            updateStatusBar();
        } else {
            if (selectedEdgeId !== null) {
                cy.$id(selectedEdgeId).removeClass('edge-selected');
            }
            selectedEdgeId = clickedEdgeId;
            edge.addClass('edge-selected');
            updateStatusBar();
        }
    });

    // Botão direito no nó -> menu contextual flutuante (desktop)
    cy.on('cxttap', 'node', function (evt) {
        openNodeContextMenu(evt.target.id(), evt.renderedPosition);
    });

    // Botão direito na aresta / arco -> menu contextual (desktop)
    cy.on('cxttap', 'edge', function (evt) {
        openEdgeContextMenu(evt.target.id(), evt.renderedPosition);
    });

    cy.on('zoom', updateZoomLabel);

    // =========================================================================
    // Menu Contextual do Nó e da Aresta
    // =========================================================================

    function applyNodeColor(node, colorName) {
        editor.setNodeColor(node, colorName);
    }

    dom.colorSwatches.addEventListener('click', function (e) {
        const btn = e.target.closest('.swatch');
        if (!btn || contextNodeId === null) return;

        const colorName = btn.dataset.color;
        const node = cy.$id(contextNodeId);
        applyNodeColor(node, colorName);
        if (roleCheckActive) {
            runRoleVerification(true);
        }
        closeContextMenu();
    });

    dom.btnContextStart.addEventListener('click', function () {
        if (contextNodeId === null) return;
        const targetId = contextNodeId;
        closeContextMenu();
        syncGraphUI();
        dom.nodeSelect.value = targetId;
        openSidebar();
        showToast(`Nó ${targetId} definido como inicial.`);
    });

    dom.btnContextDelete.addEventListener('click', function () {
        if (contextNodeId === null) return;
        const node = cy.$id(contextNodeId);
        closeContextMenu();
        if (node.length) {
            invalidateSimulationIfRunning();
            cy.remove(node);
            syncGraphUI();
        }
    });

    dom.btnCloseContext.addEventListener('click', closeContextMenu);

    // Menu Contextual da Aresta / Arco
    dom.btnCloseEdgeContext.addEventListener('click', closeContextMenu);

    dom.btnSaveEdgeWeight.addEventListener('click', function () {
        if (contextEdgeId === null) return;
        if (updateEdgeWeight(contextEdgeId, dom.edgeWeightInput.value)) {
            closeContextMenu();
        }
    });

    dom.edgeWeightInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (contextEdgeId !== null && updateEdgeWeight(contextEdgeId, dom.edgeWeightInput.value)) {
                closeContextMenu();
            }
        } else if (e.key === 'Escape') {
            closeContextMenu();
        }
    });

    dom.weightQuickChips.addEventListener('click', function (e) {
        const chip = e.target.closest('.weight-chip');
        if (!chip || contextEdgeId === null) return;
        if (updateEdgeWeight(contextEdgeId, chip.dataset.weight)) {
            closeContextMenu();
        }
    });

    dom.btnEdgeReverse.addEventListener('click', function () {
        if (contextEdgeId === null) return;
        const targetEdge = contextEdgeId;
        closeContextMenu();
        reverseEdge(targetEdge);
    });

    dom.btnEdgeDelete.addEventListener('click', function () {
        if (contextEdgeId === null) return;
        const edge = cy.$id(contextEdgeId);
        closeContextMenu();
        if (edge.length) {
            invalidateSimulationIfRunning();
            cy.remove(edge);
            syncGraphUI();
        }
    });

    // =========================================================================
    // Painel de Algoritmos e Renderização dos Estados (Ant / Prox)
    // =========================================================================

    function syncViewportAfterLayoutChange() {
        setTimeout(() => {
            cy.resize();
            inkLayer.resize();
            if (cy.elements().length > 0) {
                cy.fit(cy.elements(), 84);
                if (cy.zoom() > 1.15) {
                    cy.zoom(1.1);
                    cy.center(cy.elements());
                }
                updateZoomLabel();
            }
        }, 210);
    }

    function openSidebar() {
        dom.algoSidebar.hidden = false;
        dom.body.classList.add('sidebar-open');
        dom.btnToggleSidebar.setAttribute('aria-expanded', 'true');
        dom.btnToggleSidebar.hidden = true;
        syncViewportAfterLayoutChange();
        if (selectedAlgo === 'ROLE') {
            fitRoleCanvas();
        }
    }

    function closeSidebar() {
        dom.algoSidebar.hidden = true;
        dom.body.classList.remove('sidebar-open');
        dom.btnToggleSidebar.setAttribute('aria-expanded', 'false');
        dom.btnToggleSidebar.hidden = false;
        setActiveBrush(null);
        syncViewportAfterLayoutChange();
    }

    function normalizeSearch(str) {
        return String(str || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function updateAlgoPickerTrigger(algoId) {
        const entry = ALGO_CATALOG.find((item) => item.id === algoId) || ALGO_CATALOG[0];
        dom.algoPickerCat.textContent = entry.category;
        dom.algoPickerName.textContent = entry.name;
        dom.algoPickerSub.textContent = entry.shortSub;
    }

    function renderAlgoPickerList(filterText) {
        const q = normalizeSearch(filterText).trim();
        const filtered = ALGO_CATALOG.filter((item) => {
            if (!q) return true;
            const hay = normalizeSearch(`${item.name} ${item.category} ${item.shortSub} ${item.desc} ${item.keywords}`);
            return hay.includes(q);
        });

        dom.algoPickerList.innerHTML = '';
        algoPickerFocusedIndex = -1;

        if (filtered.length === 0) {
            dom.algoPickerList.innerHTML = '<div class="algo-picker-empty">Nenhum algoritmo encontrado.</div>';
            return;
        }

        const groups = [];
        const groupMap = new Map();
        filtered.forEach((item) => {
            if (!groupMap.has(item.category)) {
                const list = [];
                groupMap.set(item.category, list);
                groups.push({ category: item.category, items: list });
            }
            groupMap.get(item.category).push(item);
        });

        groups.forEach((group) => {
            const label = document.createElement('div');
            label.className = 'algo-group-label';
            label.textContent = group.category;
            dom.algoPickerList.appendChild(label);

            group.items.forEach((item) => {
                const isSelected = item.id === selectedAlgo;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'algo-option' + (isSelected ? ' is-selected' : '');
                btn.dataset.algo = item.id;
                btn.setAttribute('role', 'option');
                btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                btn.innerHTML = `
                    <div class="algo-option-main">
                        <div class="algo-option-title">
                            <strong>${escapeHtml(item.name)}</strong>
                            <span class="algo-option-badge">${escapeHtml(item.badge)}</span>
                        </div>
                        <span class="algo-option-desc">${escapeHtml(item.desc)}</span>
                    </div>
                    ${isSelected ? '<svg class="algo-option-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
                `;
                dom.algoPickerList.appendChild(btn);
            });
        });
    }

    function openAlgoPicker() {
        dom.algoSearchInput.value = '';
        renderAlgoPickerList('');
        dom.algoPickerMenu.hidden = false;
        dom.algoPicker.classList.add('is-open');
        dom.btnAlgoPicker.setAttribute('aria-expanded', 'true');
        dom.algoSearchInput.focus();
    }

    function closeAlgoPicker() {
        dom.algoPickerMenu.hidden = true;
        dom.algoPicker.classList.remove('is-open');
        dom.btnAlgoPicker.setAttribute('aria-expanded', 'false');
        algoPickerFocusedIndex = -1;
    }

    function selectAlgorithm(algo) {
        selectedAlgo = algo;
        updateAlgoPickerTrigger(algo);
        closeAlgoPicker();
        dom.algoHint.textContent = ALGO_DESCRIPTIONS[algo];
        renderAlgoFormulas(algo);

        const isRoleMode = algo === 'ROLE';
        const noStartNode = algo === 'KRUSKAL' || algo === 'BLOSSOM';
        dom.traversalConfig.hidden = isRoleMode;
        dom.startNodeWrap.hidden = noStartNode;
        dom.btnRunAlgo.style.flex = noStartNode ? '1' : '';
        dom.targetNodeRow.hidden = algo !== 'DIJKSTRA' && algo !== 'BELLMAN_FORD';
        dom.rolePanel.hidden = !isRoleMode;
        updateWeightedAlgoNotice();

        if (isRoleMode) {
            // Sai da visualização de BFS/DFS/Dijkstra/Bellman-Ford para exibir as cores reais de papel em G
            stopAutoPlay();
            clearAlgorithmClasses();
            dom.algoEmptyHint.hidden = true;
            dom.algoResults.hidden = true;
            fitRoleCanvas();
        } else {
            setActiveBrush(null);
            clearRoleVerification(true);
            dom.algoResults.hidden = matrizEstado.length === 0;
            dom.algoEmptyHint.hidden = matrizEstado.length > 0;
            if (matrizEstado.length > 0) {
                renderStep(currentStep);
            }
        }
    }

    function clearAlgorithmClasses() {
        cy.nodes().removeClass('algo-branco algo-cinza algo-preto algo-active algo-path algo-neg-cycle algo-blossom');
        cy.edges().removeClass('edge-tree edge-cycle edge-cross edge-active edge-path edge-neg-cycle');
    }

    function stopAutoPlay() {
        if (playTimer !== null) {
            clearInterval(playTimer);
            playTimer = null;
        }
        dom.iconPlay.classList.remove('is-hidden');
        dom.iconPause.classList.add('is-hidden');
        dom.btnStepPlay.setAttribute('aria-label', 'Reproduzir');
    }

    function toggleAutoPlay() {
        if (matrizEstado.length === 0) return;

        if (playTimer !== null) {
            stopAutoPlay();
            return;
        }

        if (currentStep >= matrizEstado.length - 1) {
            renderStep(0);
        }

        dom.iconPlay.classList.add('is-hidden');
        dom.iconPause.classList.remove('is-hidden');
        dom.btnStepPlay.setAttribute('aria-label', 'Pausar');

        playTimer = setInterval(() => {
            if (currentStep < matrizEstado.length - 1) {
                renderStep(currentStep + 1);
            } else {
                stopAutoPlay();
            }
        }, PLAY_SPEEDS[playSpeedIndex].ms);
    }

    function renderStep(index) {
        if (!matrizEstado.length) return;
        const clamped = Math.max(0, Math.min(index, matrizEstado.length - 1));
        currentStep = clamped;

        const snap = matrizEstado[clamped];
        const totalLast = matrizEstado.length - 1;

        // 1. Atualiza cabeçalho, slider e botões Ant / Prox
        const tagNames = {
            BFS: 'BFS',
            DFS: 'DFS',
            DIJKSTRA: 'Dijkstra',
            BELLMAN_FORD: 'Bellman-Ford',
            PRIM: 'Prim (AGM)',
            KRUSKAL: 'Kruskal (AGM)',
            BLOSSOM: 'Edmonds Blossom'
        };
        dom.algoRunningTag.textContent = tagNames[snap.algorithm] || snap.algorithm;
        dom.stepBadge.textContent = `Passo ${clamped} / ${totalLast}`;
        dom.stepSlider.max = String(totalLast);
        dom.stepSlider.value = String(clamped);

        dom.btnStepFirst.disabled = clamped === 0;
        dom.btnStepPrev.disabled = clamped === 0;
        dom.btnStepNext.disabled = clamped === totalLast;
        dom.btnStepLast.disabled = clamped === totalLast;

        // 2. Explicação textual do passo (com fórmulas KaTeX e códigos em JetBrains Mono)
        dom.stepDescription.classList.toggle('is-danger', Boolean(snap.isDanger));
        dom.stepDescription.innerHTML = formatMathText(snap.description);

        // 3. Estrutura auxiliar (Fila BFS, Pilha DFS, Fila Q, Arestas, Emparelhamento M ou Iterações)
        const isDijkstra = snap.algorithm === 'DIJKSTRA';
        const isBellmanFord = snap.algorithm === 'BELLMAN_FORD';
        const isPrim = snap.algorithm === 'PRIM';
        const isKruskal = snap.algorithm === 'KRUSKAL';
        const isBlossom = snap.algorithm === 'BLOSSOM';

        if (snap.algorithm === 'BFS') {
            dom.dsLabel.textContent = 'Fila (Queue)';
            dom.dsOrderHint.textContent = 'frente → fim';
        } else if (snap.algorithm === 'DFS') {
            dom.dsLabel.textContent = 'Pilha de chamadas (Stack)';
            dom.dsOrderHint.textContent = 'base → topo';
        } else if (isDijkstra) {
            dom.dsLabel.textContent = 'Fila de Prioridade (Q)';
            dom.dsOrderHint.textContent = 'menor d[v] → maior';
        } else if (isPrim) {
            dom.dsLabel.textContent = 'Fila de Prioridade (Q)';
            dom.dsOrderHint.textContent = 'menor key[v] → maior';
        } else if (isKruskal) {
            dom.dsLabel.textContent = 'Arestas ordenadas (restantes)';
            dom.dsOrderHint.textContent = 'menor peso → maior';
        } else if (isBlossom) {
            const mSize = snap.matchingSize || 0;
            dom.dsLabel.textContent = 'Emparelhamento atual (M)';
            dom.dsOrderHint.textContent = `|M| = ${mSize} ${mSize === 1 ? 'par' : 'pares'}`;
        } else {
            dom.dsLabel.textContent = 'Iterações de relaxamento';
            dom.dsOrderHint.textContent = '1 … |V|−1 · ciclo';
        }

        dom.dsItems.innerHTML = '';
        if (snap.queueOrStack.length === 0) {
            const emptySpan = document.createElement('span');
            emptySpan.className = 'ds-empty';
            emptySpan.textContent = isKruskal ? 'Concluído' : (isBlossom ? 'Nenhum par (M = ∅)' : 'Vazia');
            dom.dsItems.appendChild(emptySpan);
        } else {
            snap.queueOrStack.forEach((item, idx) => {
                const chip = document.createElement('span');
                if (isBellmanFord && typeof item === 'object' && item !== null) {
                    chip.className = 'ds-chip' + (item.danger ? ' is-danger' : (item.active ? ' is-head' : ''));
                    chip.textContent = item.label;
                } else {
                    const isHighlight = isBlossom
                        ? false
                        : (snap.algorithm === 'DFS' ? idx === snap.queueOrStack.length - 1 : idx === 0);
                    chip.className = 'ds-chip' + (isHighlight ? ' is-head' : '');
                    if (typeof item === 'object' && item !== null) {
                        chip.innerHTML = `${escapeHtml(item.id)}<small>(${escapeHtml(item.dist)})</small>`;
                    } else {
                        chip.textContent = item;
                    }
                }
                dom.dsItems.appendChild(chip);
            });
        }

        // 4. Tabela CLRS de estados (notação matemática em Latin Modern Math via KaTeX)
        const isShortestPath = isDijkstra || isBellmanFord;
        const isMst = isPrim || isKruskal;
        const isFourCol = snap.algorithm === 'BFS' || isShortestPath || isMst || isBlossom;
        if (isFourCol) {
            const thirdHeader = isBlossom
                ? renderMath('\\text{match}[v]', 'match[v]')
                : isKruskal
                    ? renderMath('\\text{rep}[v]', 'rep[v]')
                    : renderMath('\\pi[v]', 'π[v]');
            const fourthHeader = isBlossom
                ? renderMath('\\text{base}[v]', 'base[v]')
                : isPrim
                    ? renderMath('\\text{key}[v]', 'key[v]')
                    : isKruskal
                        ? renderMath('|C|', '|C|')
                        : renderMath('d[v]', 'd[v]');
            dom.tableHead.innerHTML = `<tr>
                <th class="math-th">${renderMath('v', 'v')}</th>
                <th>${(isShortestPath || isMst || isBlossom) ? 'Estado' : 'Cor'}</th>
                <th class="math-th">${thirdHeader}</th>
                <th class="math-th">${fourthHeader}</th>
            </tr>`;
        } else {
            dom.tableHead.innerHTML = `<tr>
                <th class="math-th">${renderMath('v', 'v')}</th>
                <th>Cor</th>
                <th class="math-th">${renderMath('\\pi[v]', 'π[v]')}</th>
                <th class="math-th">${renderMath('d[v]', 'd[v]')}</th>
                <th class="math-th">${renderMath('f[v]', 'f[v]')}</th>
            </tr>`;
        }

        // Atualiza legenda conforme o algoritmo em exibição
        dom.legendWhiteLabel.textContent = isBlossom ? 'Livre (exposto)' : (isKruskal ? 'Isolado (|C|=1)' : ((isShortestPath || isPrim) ? 'Aberto (∞)' : 'Branco (não visitado)'));
        dom.legendGrayLabel.textContent = isBlossom ? 'Na árvore altern.' : ((isDijkstra || isPrim) ? 'Na fila Q' : (isBellmanFord ? 'Relaxado' : 'Cinza (descoberto)'));
        dom.legendGrayLabel.parentElement.hidden = isKruskal;
        dom.legendBlackLabel.textContent = isBlossom ? 'Emparelhado' : (isMst ? 'Na AGM (T)' : (isDijkstra ? 'Fechado (S)' : (isBellmanFord ? 'Ótimo' : 'Preto (finalizado)')));
        dom.legendTreeLabel.textContent = isBlossom ? 'Aresta em M' : (isMst ? 'Aresta na AGM' : (isShortestPath ? 'Árvore mínima (SPT)' : 'Aresta de árvore'));
        dom.legendCycleLabel.textContent = isBlossom ? 'Árvore alternante' : (isKruskal ? 'Descartada (ciclo)' : ((isDijkstra || isPrim) ? 'Testada (sem melhoria)' : 'Retorno / ciclo'));
        dom.legendCycleLabel.parentElement.hidden = isBellmanFord;
        dom.legendCross.hidden = (isPrim || isBlossom) ? false : (!isDirected || isShortestPath || isKruskal);
        dom.legendCross.lastChild.textContent = isBlossom ? 'Flor (Blossom)' : (isPrim ? 'Candidata (corte)' : 'Avanço / cruzamento');
        dom.legendPath.hidden = !isShortestPath && !isBlossom;
        dom.legendPath.lastChild.textContent = isBlossom ? 'Caminho aumentante' : 'Caminho mínimo';
        dom.legendNegCycle.hidden = !isBellmanFord;

        const emptyMath = renderMath('\\varnothing', '∅');
        const infMath = renderMath('\\infty', '∞');

        const stateLabels = isBlossom
            ? { Branco: 'Livre', Cinza: 'Árvore', Preto: 'Emparelhado' }
            : isKruskal
                ? { Branco: 'Isolado', Cinza: 'Unido', Preto: 'Na AGM' }
                : isPrim
                    ? { Branco: 'Aberto', Cinza: 'Fila Q', Preto: 'Na AGM' }
                    : isDijkstra
                        ? { Branco: 'Aberto', Cinza: 'Fila Q', Preto: 'Fechado' }
                        : { Branco: 'Aberto', Cinza: 'Relaxado', Preto: 'Ótimo' };

        const negCycleNodeSet = new Set(snap.negCycleNodes || []);
        const blossomNodeSet = new Set(snap.blossomNodes || []);

        dom.tableBody.innerHTML = '';
        snap.nodeIds.forEach((id) => {
            const tr = document.createElement('tr');
            if (negCycleNodeSet.has(id)) {
                tr.classList.add('is-row-invalid');
            } else if (snap.changedNodes.includes(id)) {
                tr.classList.add('is-changed');
            }

            const corVal = snap.cor[id];
            const corClass = blossomNodeSet.has(id)
                ? 'badge-blossom'
                : `badge-${corVal.toLowerCase()}`;
            const badgeText = negCycleNodeSet.has(id)
                ? 'Ciclo −'
                : blossomNodeSet.has(id)
                    ? 'Flor B'
                    : ((isShortestPath || isMst || isBlossom) ? (stateLabels[corVal] || corVal) : corVal);
            const piVal = snap.pi[id] === null ? emptyMath : escapeHtml(snap.pi[id]);

            if (isFourCol) {
                const dVal = snap.d[id] === null ? (isBlossom ? '—' : infMath) : escapeHtml(snap.d[id]);
                tr.innerHTML = `
                    <td><strong>${escapeHtml(id)}</strong></td>
                    <td><span class="color-badge ${corClass}">${badgeText}</span></td>
                    <td>${piVal}</td>
                    <td>${dVal}</td>
                `;
            } else {
                const dVal = snap.d[id] === null ? '—' : escapeHtml(snap.d[id]);
                const fVal = snap.f[id] === null ? '—' : escapeHtml(snap.f[id]);
                tr.innerHTML = `
                    <td><strong>${escapeHtml(id)}</strong></td>
                    <td><span class="color-badge ${corClass}">${badgeText}</span></td>
                    <td>${piVal}</td>
                    <td>${dVal}</td>
                    <td>${fVal}</td>
                `;
            }
            dom.tableBody.appendChild(tr);
        });

        // 5. Pinta o grafo de forma determinística conforme o snapshot atual
        clearAlgorithmClasses();

        const pathNodeSet = new Set(snap.pathNodes || []);

        snap.nodeIds.forEach((id) => {
            const node = cy.$id(id);
            if (!node.length) return;
            const c = snap.cor[id];
            if (c === 'Branco') node.addClass('algo-branco');
            else if (c === 'Cinza') node.addClass('algo-cinza');
            else if (c === 'Preto') node.addClass('algo-preto');

            if (snap.activeNode === id) {
                node.addClass('algo-active');
            }
            if (blossomNodeSet.has(id)) {
                node.addClass('algo-blossom');
            }
            if (pathNodeSet.has(id)) {
                node.addClass('algo-path');
            }
            if (negCycleNodeSet.has(id)) {
                node.addClass('algo-neg-cycle');
            }
        });

        Object.keys(snap.edgeStates).forEach((edgeId) => {
            const edge = cy.$id(edgeId);
            if (!edge.length) return;
            const kind = snap.edgeStates[edgeId];
            if (kind === 'neg-cycle') edge.addClass('edge-neg-cycle');
            else if (kind === 'path') edge.addClass('edge-path');
            else if (kind === 'tree') edge.addClass('edge-tree');
            else if (kind === 'cross') edge.addClass('edge-cross');
            else edge.addClass('edge-cycle');
        });

        if (snap.activeEdge) {
            cy.$id(snap.activeEdge).addClass('edge-active');
        }
    }

    function runSelectedAlgorithm() {
        clearSelection();
        stopAutoPlay();

        const { adj, nodeIds } = makeListaAdj();
        if (nodeIds.length === 0) {
            showToast('Crie pelo menos um nó na lousa antes de executar.');
            return;
        }

        if ((selectedAlgo === 'PRIM' || selectedAlgo === 'KRUSKAL' || selectedAlgo === 'BLOSSOM') && isDirected) {
            const name = selectedAlgo === 'PRIM'
                ? 'Prim'
                : (selectedAlgo === 'KRUSKAL' ? 'Kruskal' : 'Edmonds Blossom');
            showToast(`O algoritmo de ${name} requer um grafo não direcionado. Desative o modo Direcionado.`);
            return;
        }

        if (selectedAlgo === 'DIJKSTRA' && isWeighted) {
            const negativeEdges = cy.edges().filter((e) => Number(e.data('weight')) < 0);
            if (negativeEdges.length > 0) {
                showToast('Dijkstra exige pesos não negativos (w ≥ 0). Corrija arestas negativas.');
                return;
            }
        }

        const startId = dom.nodeSelect.value;
        const needsStart = selectedAlgo !== 'KRUSKAL' && selectedAlgo !== 'BLOSSOM';
        if (needsStart && (!startId || !nodeIds.includes(startId))) {
            showToast('Selecione um nó inicial válido.');
            return;
        }

        const targetVal = (selectedAlgo === 'DIJKSTRA' || selectedAlgo === 'BELLMAN_FORD')
            ? dom.nodeTargetSelect.value
            : '';
        const algoOptions = {
            isDirected: isDirected,
            isWeighted: isWeighted,
            getEdgeWeight: getEdgeWeight,
            targetId: targetVal || null
        };

        const algoritmos = window.SGD.Algoritmos;
        if (selectedAlgo === 'BFS') {
            matrizEstado = algoritmos.bfs(adj, nodeIds, startId, findEdgeId, algoOptions);
        } else if (selectedAlgo === 'DFS') {
            matrizEstado = algoritmos.dfs(adj, nodeIds, startId, findEdgeId, algoOptions);
        } else if (selectedAlgo === 'DIJKSTRA') {
            matrizEstado = algoritmos.dijkstra(adj, nodeIds, startId, findEdgeId, algoOptions);
        } else if (selectedAlgo === 'BELLMAN_FORD') {
            const edgesList = cy.edges().map((e) => ({
                id: e.id(),
                source: e.source().id(),
                target: e.target().id(),
                weight: getEdgeWeight(e.id())
            }));
            matrizEstado = algoritmos.bellmanFord(edgesList, nodeIds, startId, findEdgeId, algoOptions);
        } else if (selectedAlgo === 'PRIM') {
            matrizEstado = algoritmos.prim(adj, nodeIds, startId, findEdgeId, algoOptions);
        } else if (selectedAlgo === 'KRUSKAL') {
            const edgesList = cy.edges().map((e) => ({
                id: e.id(),
                source: e.source().id(),
                target: e.target().id(),
                weight: getEdgeWeight(e.id())
            }));
            matrizEstado = algoritmos.kruskal(edgesList, nodeIds, algoOptions);
        } else if (selectedAlgo === 'BLOSSOM') {
            matrizEstado = algoritmos.edmondsBlossom(adj, nodeIds, findEdgeId);
        }

        dom.algoEmptyHint.hidden = true;
        dom.algoResults.hidden = false;
        dom.sidebarActiveDot.hidden = false;

        renderStep(0);
    }

    function resetVisual() {
        stopAutoPlay();
        matrizEstado = [];
        currentStep = 0;
        clearAlgorithmClasses();
        clearSelection();
        dom.algoResults.hidden = true;
        dom.algoEmptyHint.hidden = false;
        dom.sidebarActiveDot.hidden = true;
        showToast('Visual do grafo restaurado.');
    }

    // =========================================================================
    // Grafos de Exemplo (Presets)
    // =========================================================================

    const PRESETS = {
        classic: {
            label: 'Grafo Clássico',
            nodes: [
                { id: '0', x: 240, y: 140 },
                { id: '1', x: 120, y: 260 },
                { id: '2', x: 360, y: 260 },
                { id: '3', x: 60, y: 390 },
                { id: '4', x: 200, y: 390 },
                { id: '5', x: 340, y: 390 },
                { id: '6', x: 460, y: 390 }
            ],
            edges: [
                ['0', '1'], ['0', '2'], ['1', '3'], ['1', '4'],
                ['2', '4'], ['2', '5'], ['2', '6'], ['4', '5']
            ]
        },
        tree: {
            label: 'Árvore Binária',
            nodes: [
                { id: '0', x: 320, y: 110 },
                { id: '1', x: 180, y: 220 },
                { id: '2', x: 460, y: 220 },
                { id: '3', x: 110, y: 340 },
                { id: '4', x: 250, y: 340 },
                { id: '5', x: 390, y: 340 },
                { id: '6', x: 530, y: 340 }
            ],
            edges: [
                ['0', '1'], ['0', '2'], ['1', '3'], ['1', '4'], ['2', '5'], ['2', '6']
            ]
        },
        disconnected: {
            label: 'Componentes Desconexos',
            nodes: [
                { id: '0', x: 150, y: 180 },
                { id: '1', x: 70, y: 310 },
                { id: '2', x: 230, y: 310 },
                { id: '3', x: 420, y: 180 },
                { id: '4', x: 360, y: 310 },
                { id: '5', x: 480, y: 310 }
            ],
            edges: [
                ['0', '1'], ['0', '2'], ['1', '2'],
                ['3', '4'], ['4', '5']
            ]
        },
        grid: {
            label: 'Grade 3×3',
            nodes: [
                { id: '0', x: 160, y: 140 }, { id: '1', x: 290, y: 140 }, { id: '2', x: 420, y: 140 },
                { id: '3', x: 160, y: 260 }, { id: '4', x: 290, y: 260 }, { id: '5', x: 420, y: 260 },
                { id: '6', x: 160, y: 380 }, { id: '7', x: 290, y: 380 }, { id: '8', x: 420, y: 380 }
            ],
            edges: [
                ['0', '1'], ['1', '2'],
                ['3', '4'], ['4', '5'],
                ['6', '7'], ['7', '8'],
                ['0', '3'], ['3', '6'],
                ['1', '4'], ['4', '7'],
                ['2', '5'], ['5', '8']
            ]
        },
        directedWeighted: {
            label: 'Dígrafo Ponderado',
            directed: true,
            weighted: true,
            nodes: [
                { id: '0', x: 120, y: 240, color: 'blue' },
                { id: '1', x: 270, y: 120 },
                { id: '2', x: 270, y: 360 },
                { id: '3', x: 450, y: 120 },
                { id: '4', x: 450, y: 360 },
                { id: '5', x: 600, y: 240, color: 'emerald' }
            ],
            edges: [
                ['0', '1', 4],
                ['0', '2', 2],
                ['1', '2', 1],
                ['2', '1', 3],
                ['1', '3', 5],
                ['2', '4', 7],
                ['3', '4', 2],
                ['3', '5', 6],
                ['4', '5', 3],
                ['4', '0', 8]
            ]
        },
        negativeWeights: {
            label: 'Pesos Negativos (CLRS)',
            directed: true,
            weighted: true,
            // Clássico da Figura 24.4 do CLRS (sem ciclo negativo):
            // d[0]=0, d[1]=2, d[2]=7, d[3]=4, d[4]=-2
            nodes: [
                { id: '0', x: 105, y: 240, color: 'blue' },
                { id: '1', x: 295, y: 110 },
                { id: '2', x: 255, y: 370 },
                { id: '3', x: 495, y: 110 },
                { id: '4', x: 555, y: 370, color: 'emerald' }
            ],
            edges: [
                ['0', '1', 6],
                ['0', '2', 7],
                ['1', '2', 8],
                ['1', '3', 5],
                ['1', '4', -4],
                ['2', '3', -3],
                ['2', '4', 9],
                ['3', '1', -2],
                ['4', '0', 2],
                ['4', '3', 7]
            ]
        },
        weightedMst: {
            label: 'Grafo Ponderado (AGM)',
            directed: false,
            weighted: true,
            // Grafo planar não direcionado (0 cruzamentos), ideal para Prim:
            // AGM a partir de 0: (0,2)=5, (2,5)=6, (5,6)=4, (0,1)=7, (1,4)=7, (4,3)=5 -> W(T) = 34
            nodes: [
                { id: '0', x: 90, y: 245, color: 'blue' },
                { id: '1', x: 240, y: 115 },
                { id: '2', x: 240, y: 375 },
                { id: '3', x: 380, y: 245 },
                { id: '4', x: 520, y: 115 },
                { id: '5', x: 520, y: 375 },
                { id: '6', x: 670, y: 245 }
            ],
            edges: [
                ['0', '1', 7], ['0', '2', 5],
                ['1', '2', 9], ['1', '3', 8], ['1', '4', 7],
                ['2', '3', 15], ['2', '5', 6],
                ['3', '4', 5], ['3', '5', 8],
                ['4', '5', 9], ['4', '6', 11], ['5', '6', 4]
            ]
        },
        edmondsBlossom: {
            label: 'Flor de Edmonds (Blossom)',
            directed: false,
            weighted: false,
            // Clássico "Paths, Trees, and Flowers": haste 6-0-1, pentágono 1-2-3-4-5, saída 4-7.
            // Contrai a flor {1,2,3,4,5} na base 1 e encontra emparelhamento perfeito |M| = 4!
            nodes: [
                { id: '6', x: 70, y: 260, color: 'emerald' },
                { id: '0', x: 190, y: 260 },
                { id: '1', x: 315, y: 260, color: 'violet' },
                { id: '2', x: 405, y: 145 },
                { id: '3', x: 540, y: 185 },
                { id: '4', x: 540, y: 335 },
                { id: '5', x: 405, y: 375 },
                { id: '7', x: 675, y: 335, color: 'emerald' }
            ],
            edges: [
                ['6', '0'], ['0', '1'],
                ['1', '2'], ['2', '3'], ['3', '4'], ['4', '5'], ['5', '1'],
                ['4', '7']
            ]
        },
        p4Reducible: {
            label: 'P₄-Redutível',
            // (P4 ∪ P4) ⋈ K1: vértice universal 0 ligado a dois P4 induzidos disjuntos (1-2-3-4 e 5-6-7-8)
            nodes: [
                { id: '0', x: 360, y: 90, color: 'violet' },
                { id: '1', x: 80, y: 260, color: 'blue' },
                { id: '2', x: 165, y: 350, color: 'blue' },
                { id: '3', x: 250, y: 260, color: 'blue' },
                { id: '4', x: 310, y: 350, color: 'blue' },
                { id: '5', x: 410, y: 350, color: 'emerald' },
                { id: '6', x: 470, y: 260, color: 'emerald' },
                { id: '7', x: 555, y: 350, color: 'emerald' },
                { id: '8', x: 640, y: 260, color: 'emerald' }
            ],
            edges: [
                ['1', '2'], ['2', '3'], ['3', '4'],
                ['5', '6'], ['6', '7'], ['7', '8'],
                ['0', '1'], ['0', '2'], ['0', '3'], ['0', '4'],
                ['0', '5'], ['0', '6'], ['0', '7'], ['0', '8']
            ]
        },
        p4SparseSpider: {
            label: 'P₄-Esparso (Aranha)',
            // Aranha fina (R, K, S):
            // R = {0..5} cabeça cografo P3 ∪ P3 (0-1-2 e 3-4-5) com |R| = 6 > 5 e 0 P4 induzidos
            // K = {6, 7, 8} corpo (clique K3), totalmente adjacente a R
            // S = {9, 10, 11} pernas (conjunto independente), emparelhamento perfeito com K
            nodes: [
                { id: '0', x: 95, y: 155, color: 'blue' },
                { id: '1', x: 205, y: 55, color: 'blue' },
                { id: '2', x: 295, y: 155, color: 'blue' },
                { id: '3', x: 425, y: 155, color: 'blue' },
                { id: '4', x: 515, y: 55, color: 'blue' },
                { id: '5', x: 625, y: 155, color: 'blue' },
                { id: '6', x: 195, y: 325, color: 'amber' },
                { id: '7', x: 360, y: 380, color: 'amber' },
                { id: '8', x: 525, y: 325, color: 'amber' },
                { id: '9', x: 135, y: 485, color: 'emerald' },
                { id: '10', x: 360, y: 520, color: 'emerald' },
                { id: '11', x: 585, y: 485, color: 'emerald' }
            ],
            edges: [
                // Cabeça cografo R = P3 ∪ P3 (6 vértices, 0 P4 induzidos)
                ['0', '1'], ['1', '2'],
                ['3', '4'], ['4', '5'],
                // Corpo K (clique K3)
                ['6', '7'], ['7', '8'], ['6', '8'],
                // Pernas S (emparelhamento fino S-K)
                ['6', '9'], ['7', '10'], ['8', '11'],
                // Junção completa R ⋈ K
                ['0', '6'], ['0', '7'], ['0', '8'],
                ['1', '6'], ['1', '7'], ['1', '8'],
                ['2', '6'], ['2', '7'], ['2', '8'],
                ['3', '6'], ['3', '7'], ['3', '8'],
                ['4', '6'], ['4', '7'], ['4', '8'],
                ['5', '6'], ['5', '7'], ['5', '8']
            ]
        }
    };

    function loadPreset(presetKey) {
        const preset = PRESETS[presetKey];
        if (!preset) return;

        invalidateSimulationIfRunning();
        clearSelection();
        closeContextMenu();
        closePopovers();

        cy.elements().remove();

        isDirected = Boolean(preset.directed);
        isWeighted = Boolean(preset.weighted);

        const elements = [];
        preset.nodes.forEach((n) => {
            const color = n.color || 'default';
            elements.push({
                group: 'nodes',
                data: { id: n.id, customColor: color },
                classes: color !== 'default' ? `color-${color}` : '',
                position: { x: n.x, y: n.y }
            });
        });
        preset.edges.forEach(([s, t, w]) => {
            elements.push({
                group: 'edges',
                data: { id: `e-${s}-${t}`, source: s, target: t, weight: w !== undefined ? w : 1 }
            });
        });

        cy.add(elements);
        editor.setNextNodeCounter(preset.nodes.length);
        editor.clearSubgraphSelection(true);

        syncGraphModeUI();

        // Centraliza com folga para o painel lateral e barras flutuantes
        cy.fit(cy.elements(), 110);
        if (cy.zoom() > 1.2) {
            cy.zoom(1.1);
            cy.center(cy.elements());
        }
        updateZoomLabel();
        showToast(`${preset.label} carregado na lousa.`);
    }

    // =========================================================================
    // Exportação PNG e Alternância de Tema
    // =========================================================================

    function exportPng() {
        closeContextMenu();
        closePopovers();

        if (cy.nodes().length === 0) {
            showToast('Adicione nós na lousa antes de exportar.');
            return;
        }

        const isDark = dom.body.dataset.theme === 'dark';
        const pngDataUrl = cy.png({
            full: true,
            scale: 2,
            bg: isDark ? '#0b1120' : '#f8fafc'
        });

        const link = document.createElement('a');
        link.href = pngDataUrl;
        link.download = 'sgd-grafo.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('Imagem PNG exportada!');
    }

    function applyTheme(theme) {
        dom.body.dataset.theme = theme;
        const isDark = theme === 'dark';
        dom.iconMoon.classList.toggle('is-hidden', isDark);
        dom.iconSun.classList.toggle('is-hidden', !isDark);
        cy.style(buildCyStyle(theme));
        if (typeof cyRole !== 'undefined' && cyRole) {
            cyRole.style(buildRoleCyStyle(theme));
        }
        try {
            localStorage.setItem('sgd-theme', theme);
        } catch (_) {
            // Ignora restrições de armazenamento
        }
    }

    // =========================================================================
    // Editor Interativo do Grafo de Papel (R) e Verificação Polinomial
    // =========================================================================

    function buildRoleCyStyle(theme) {
        const isDark = theme === 'dark';
        return [
            {
                selector: 'node',
                style: {
                    'width': 36,
                    'height': 36,
                    'background-color': 'data(hex)',
                    'border-width': 2.5,
                    'border-color': 'data(border)',
                    'label': 'data(label)',
                    'color': '#ffffff',
                    'font-family': 'JetBrains Mono, monospace',
                    'font-size': 11.5,
                    'font-weight': 600,
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'node.role-link-selected',
                style: {
                    'width': 42,
                    'height': 42,
                    'border-color': isDark ? '#f8fafc' : '#0f172a',
                    'border-width': 3.5
                }
            },
            {
                selector: 'edge',
                style: {
                    'width': 2.4,
                    'line-color': isDark ? '#94a3b8' : '#475569',
                    'target-arrow-shape': isDirected ? 'triangle' : 'none',
                    'target-arrow-color': isDark ? '#94a3b8' : '#475569',
                    'arrow-scale': 0.9,
                    'curve-style': 'bezier',
                    'loop-direction': '-45deg',
                    'loop-sweep': '58deg',
                    'control-point-step-size': 34,
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'edge.role-edge-selected',
                style: {
                    'line-color': '#dc2626',
                    'target-arrow-color': '#dc2626',
                    'width': 3.6
                }
            }
        ];
    }

    const cyRole = cytoscape({
        container: dom.cyRoleContainer,
        elements: [],
        style: buildRoleCyStyle('light'),
        minZoom: 0.6,
        maxZoom: 1.8,
        userZoomingEnabled: false,
        boxSelectionEnabled: false,
        selectionType: 'single'
    });

    dom.cyRoleContainer.addEventListener('contextmenu', function (e) {
        e.preventDefault();
    });

    function clearRoleEditorSelection() {
        if (roleSelectedNodeId !== null) {
            cyRole.$id(roleSelectedNodeId).removeClass('role-link-selected');
            roleSelectedNodeId = null;
        }
        if (roleSelectedEdgeId !== null) {
            cyRole.$id(roleSelectedEdgeId).removeClass('role-edge-selected');
            roleSelectedEdgeId = null;
        }
    }

    function fitRoleCanvas() {
        setTimeout(() => {
            cyRole.resize();
            if (cyRole.elements().length > 0) {
                cyRole.fit(cyRole.elements(), 28);
                if (cyRole.zoom() > 1.15) {
                    cyRole.zoom(1.05);
                    cyRole.center(cyRole.elements());
                }
            }
        }, 40);
    }

    function syncRolePaletteUI() {
        const present = new Set(cyRole.nodes().map((n) => n.id()));
        dom.rolePalette.querySelectorAll('.role-chip').forEach((btn) => {
            btn.classList.toggle('is-in-role', present.has(btn.dataset.role));
        });
        dom.roleCanvasEmpty.hidden = present.size > 0;
    }

    function findRoleEdgeId(u, v) {
        const found = cyRole.edges().filter((edge) => {
            const s = edge.source().id();
            const t = edge.target().id();
            if (isDirected) {
                return s === u && t === v;
            }
            return (s === u && t === v) || (s === v && t === u);
        });
        return found.length > 0 ? found[0].id() : null;
    }

    function toggleRoleNode(roleId) {
        clearRoleEditorSelection();
        const existing = cyRole.$id(roleId);
        if (existing.length) {
            cyRole.remove(existing);
        } else {
            const meta = ROLE_META[roleId] || ROLE_META.default;
            const count = cyRole.nodes().length;
            const angle = (count * Math.PI * 2) / 6 - Math.PI / 2;
            const cx = 150 + Math.cos(angle) * 62;
            const cyPos = 92 + Math.sin(angle) * 46;
            cyRole.add({
                group: 'nodes',
                data: {
                    id: roleId,
                    label: meta.short,
                    hex: meta.hex,
                    border: meta.border
                },
                position: { x: cx, y: cyPos }
            });
        }
        syncRolePaletteUI();
        fitRoleCanvas();
        if (roleCheckActive) {
            runRoleVerification(true);
        }
    }

    cyRole.on('tap', function (evt) {
        if (evt.target === cyRole) {
            clearRoleEditorSelection();
        }
    });

    cyRole.on('tap', 'node', function (evt) {
        const node = evt.target;
        const clickedId = node.id();

        if (roleSelectedEdgeId !== null) {
            cyRole.$id(roleSelectedEdgeId).removeClass('role-edge-selected');
            roleSelectedEdgeId = null;
        }

        if (roleSelectedNodeId === null) {
            roleSelectedNodeId = clickedId;
            node.addClass('role-link-selected');
            return;
        }

        const existingEdgeId = findRoleEdgeId(roleSelectedNodeId, clickedId);
        if (existingEdgeId) {
            cyRole.remove(cyRole.$id(existingEdgeId));
        } else {
            cyRole.add({
                group: 'edges',
                data: {
                    id: `re-${roleSelectedNodeId}-${clickedId}`,
                    source: roleSelectedNodeId,
                    target: clickedId
                }
            });
        }

        clearRoleEditorSelection();
        fitRoleCanvas();
        if (roleCheckActive) {
            runRoleVerification(true);
        }
    });

    cyRole.on('tap', 'edge', function (evt) {
        const edge = evt.target;
        const clickedId = edge.id();

        if (roleSelectedNodeId !== null) {
            cyRole.$id(roleSelectedNodeId).removeClass('role-link-selected');
            roleSelectedNodeId = null;
        }

        if (roleSelectedEdgeId === clickedId) {
            cyRole.remove(edge);
            roleSelectedEdgeId = null;
            if (roleCheckActive) {
                runRoleVerification(true);
            }
        } else {
            if (roleSelectedEdgeId !== null) {
                cyRole.$id(roleSelectedEdgeId).removeClass('role-edge-selected');
            }
            roleSelectedEdgeId = clickedId;
            edge.addClass('role-edge-selected');
        }
    });

    cyRole.on('cxttap', 'node', function (evt) {
        clearRoleEditorSelection();
        cyRole.remove(evt.target);
        syncRolePaletteUI();
        if (roleCheckActive) {
            runRoleVerification(true);
        }
    });

    const ROLE_PRESETS = {
        k2: {
            label: 'K₂ (Bipartido)',
            nodes: [
                { id: 'blue', x: 95, y: 92 },
                { id: 'emerald', x: 225, y: 92 }
            ],
            edges: [['blue', 'emerald']]
        },
        k2Loop: {
            label: 'K₂ com 1 laço',
            nodes: [
                { id: 'blue', x: 105, y: 98 },
                { id: 'emerald', x: 230, y: 98 }
            ],
            edges: [['blue', 'blue'], ['blue', 'emerald']]
        },
        k2DoubleLoop: {
            label: 'K₂ com 2 laços',
            nodes: [
                { id: 'blue', x: 105, y: 98 },
                { id: 'emerald', x: 230, y: 98 }
            ],
            edges: [['blue', 'blue'], ['emerald', 'emerald'], ['blue', 'emerald']]
        },
        spider3: {
            label: 'Aranha (3 papéis)',
            nodes: [
                { id: 'blue', x: 72, y: 104 },
                { id: 'amber', x: 165, y: 104 },
                { id: 'emerald', x: 258, y: 104 }
            ],
            edges: [
                ['blue', 'blue'],
                ['amber', 'amber'],
                ['blue', 'amber'],
                ['amber', 'emerald']
            ]
        },
        p4Red3: {
            label: 'P₄-Redutível (3 papéis)',
            nodes: [
                { id: 'blue', x: 72, y: 104 },
                { id: 'violet', x: 165, y: 104 },
                { id: 'emerald', x: 258, y: 104 }
            ],
            edges: [
                ['blue', 'blue'],
                ['emerald', 'emerald'],
                ['blue', 'violet'],
                ['violet', 'emerald']
            ]
        }
    };

    function loadRolePreset(key, silent) {
        clearRoleEditorSelection();
        cyRole.elements().remove();

        if (key === 'clear') {
            syncRolePaletteUI();
            clearRoleVerification(true);
            if (!silent) showToast('Grafo de papel R limpo.');
            return;
        }

        const preset = ROLE_PRESETS[key];
        if (!preset) return;

        const elements = [];
        preset.nodes.forEach((n) => {
            const meta = ROLE_META[n.id] || ROLE_META.default;
            elements.push({
                group: 'nodes',
                data: { id: n.id, label: meta.short, hex: meta.hex, border: meta.border },
                position: { x: n.x, y: n.y }
            });
        });
        preset.edges.forEach(([s, t]) => {
            elements.push({
                group: 'edges',
                data: { id: `re-${s}-${t}`, source: s, target: t }
            });
        });

        cyRole.add(elements);
        syncRolePaletteUI();
        fitRoleCanvas();

        if (roleCheckActive) {
            runRoleVerification(true);
        }
        if (!silent) {
            showToast(`Modelo "${preset.label}" carregado em R.`);
        }
    }

    function setActiveBrush(brushColor) {
        activeBrush = brushColor;
        dom.body.classList.toggle('brush-active', activeBrush !== null);

        dom.roleBrushBar.querySelectorAll('.brush-chip').forEach((btn) => {
            const val = btn.dataset.brush === 'none' ? null : btn.dataset.brush;
            btn.classList.toggle('is-active', val === activeBrush);
        });

        if (activeBrush === null) {
            dom.roleBrushStatus.textContent = 'Modo edição normal';
        } else {
            const meta = ROLE_META[activeBrush] || ROLE_META.default;
            dom.roleBrushStatus.textContent = `Pintando: ${meta.name}`;
            clearSelection();
        }
        updateStatusBar();
    }

    function renderRoleTagHtml(roleId) {
        const meta = ROLE_META[roleId] || ROLE_META.default;
        return `<span class="role-mini-tag" title="${escapeHtml(meta.name)}"><span class="role-dot" style="--role-color: ${meta.hex};"></span>${escapeHtml(meta.short)}</span>`;
    }

    function renderRoleSetHtml(roleIds) {
        if (!roleIds || roleIds.length === 0) {
            return renderMath('\\varnothing', '∅');
        }
        return `<span class="role-mini-list">${roleIds.map(renderRoleTagHtml).join('')}</span>`;
    }

    function clearRoleVerification(silent) {
        roleCheckActive = false;
        cy.nodes().removeClass('role-valid role-invalid role-focus');
        cy.edges().removeClass('role-forbidden');
        dom.roleResults.hidden = true;
        if (!silent) {
            showToast('Destaque da verificação limpo.');
        }
    }

    function runRoleVerification(silent) {
        const { adj: adjG, nodeIds } = makeListaAdj();
        if (nodeIds.length === 0) {
            if (!silent) showToast('Crie ou carregue um grafo na lousa G primeiro.');
            return;
        }

        const roleIds = cyRole.nodes().map((n) => n.id()).sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));
        if (roleIds.length === 0) {
            if (!silent) showToast('Adicione pelo menos um papel (cor) no grafo R.');
            return;
        }

        const colorsG = {};
        cy.nodes().forEach((n) => {
            colorsG[n.id()] = n.data('customColor') || 'default';
        });

        const edgesG = cy.edges().map((e) => ({
            id: e.id(),
            source: e.source().id(),
            target: e.target().id()
        }));

        const adjR = {};
        roleIds.forEach((r) => {
            adjR[r] = [];
        });
        cyRole.edges().forEach((e) => {
            const s = e.source().id();
            const t = e.target().id();
            if (adjR[s] && !adjR[s].includes(t)) adjR[s].push(t);
            if (!isDirected && adjR[t] && !adjR[t].includes(s)) adjR[t].push(s);
        });

        const result = window.SGD.Verificadores.atribuicaoDePapeis(
            { nodeIds: nodeIds, colors: colorsG, adj: adjG, edges: edgesG },
            { roleIds: roleIds, adj: adjR },
            { requireSurjective: dom.chkRoleSurjective.checked, isDirected: isDirected }
        );

        roleCheckActive = true;
        cy.nodes().removeClass('role-valid role-invalid role-focus');
        cy.edges().removeClass('role-forbidden');

        result.rows.forEach((row) => {
            cy.$id(row.vertex).addClass(row.valid ? 'role-valid' : 'role-invalid');
        });
        result.forbiddenEdgeIds.forEach((edgeId) => {
            cy.$id(edgeId).addClass('role-forbidden');
        });

        // Banner de veredito
        dom.roleVerdict.classList.remove('is-valid', 'is-invalid');
        dom.roleVerdict.classList.add(result.isValid ? 'is-valid' : 'is-invalid');

        const eqFormula = renderMath('p(N_G(v)) = N_R(p(v))', 'p(N_G(v)) = N_R(p(v))');
        if (result.isValid) {
            const surjNote = result.isSurjective
                ? 'Atribuição sobrejetiva.'
                : 'Homomorfismo localmente sobrejetivo (nem todos os papéis de R foram usados).';
            dom.roleVerdict.innerHTML = `
                <strong>Atribuição válida!</strong>
                Todos os ${result.validCount} vértices satisfazem ${eqFormula}. ${surjNote}
            `;
        } else {
            const parts = [];
            if (!result.isLocallyValid) {
                parts.push(`${result.invalidCount} de ${result.rows.length} vértice(s) violam ${eqFormula}.`);
            }
            if (result.requireSurjective && !result.isSurjective) {
                const unusedNames = result.unusedRoles.map((r) => (ROLE_META[r] || ROLE_META.default).name).join(', ');
                parts.push(`Não é sobrejetiva — papel(is) sem uso em G: ${escapeHtml(unusedNames)}.`);
            }
            dom.roleVerdict.innerHTML = `
                <strong>Atribuição inválida</strong>
                ${parts.join(' ')}
            `;
        }

        // Cabeçalho e linhas da tabela diagnóstica
        dom.roleTableHead.innerHTML = `<tr>
            <th class="math-th">${renderMath('v', 'v')}</th>
            <th class="math-th">${renderMath('p(v)', 'p(v)')}</th>
            <th class="math-th">${renderMath('p(N_G(v))', 'p(N_G(v))')}</th>
            <th class="math-th">${renderMath('N_R(p(v))', 'N_R(p(v))')}</th>
            <th>OK</th>
        </tr>`;

        dom.roleTableBody.innerHTML = '';
        result.rows.forEach((row) => {
            const tr = document.createElement('tr');
            tr.dataset.vertex = row.vertex;
            if (!row.valid) {
                tr.classList.add('is-row-invalid');
            }

            let noteHtml = '';
            if (!row.inRoleGraph) {
                noteHtml = '<span class="role-row-note">Cor não existe em R</span>';
            } else if (!row.valid) {
                const errs = [];
                if (row.forbidden.length > 0) {
                    const names = row.forbidden.map((r) => (ROLE_META[r] || ROLE_META.default).short).join(', ');
                    errs.push(`Proibido: ${names}`);
                }
                if (row.missing.length > 0) {
                    const names = row.missing.map((r) => (ROLE_META[r] || ROLE_META.default).short).join(', ');
                    errs.push(`Falta: ${names}`);
                }
                noteHtml = `<span class="role-row-note">${escapeHtml(errs.join(' · '))}</span>`;
            }

            tr.innerHTML = `
                <td><strong>${escapeHtml(row.vertex)}</strong></td>
                <td>${renderRoleTagHtml(row.role)}</td>
                <td>${renderRoleSetHtml(row.observed)}${noteHtml}</td>
                <td>${row.inRoleGraph ? renderRoleSetHtml(row.expected) : '—'}</td>
                <td><span class="${row.valid ? 'role-status-ok' : 'role-status-err'}">${row.valid ? '✓' : '✗'}</span></td>
            `;
            dom.roleTableBody.appendChild(tr);
        });

        dom.roleResults.hidden = false;
        if (!silent) {
            showToast(result.isValid
                ? 'Atribuição de papéis válida!'
                : 'Conflitos encontrados na atribuição de papéis.');
        }
    }

    // =========================================================================
    // Event Listeners de UI e Atalhos de Teclado
    // =========================================================================

    dom.btnLoadDemo.addEventListener('click', () => loadPreset('classic'));

    dom.btnPresets.addEventListener('click', function (e) {
        e.stopPropagation();
        const willOpen = dom.presetsMenu.hidden;
        closePopovers();
        dom.presetsMenu.hidden = !willOpen;
        dom.btnPresets.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });

    dom.presetsMenu.addEventListener('click', function (e) {
        const item = e.target.closest('[data-preset]');
        if (item) {
            loadPreset(item.dataset.preset);
        }
    });

    dom.btnToggleDirected.addEventListener('click', function () {
        setDirectedMode(!isDirected, false);
    });

    dom.btnToggleWeighted.addEventListener('click', function () {
        setWeightedMode(!isWeighted, false);
    });

    dom.btnStatusWeightSave.addEventListener('click', function () {
        if (selectedEdgeId !== null) {
            updateEdgeWeight(selectedEdgeId, dom.statusWeightInput.value);
        }
    });

    dom.statusWeightInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && selectedEdgeId !== null) {
            e.preventDefault();
            updateEdgeWeight(selectedEdgeId, dom.statusWeightInput.value);
        } else if (e.key === 'Escape') {
            clearSelection();
        }
    });

    dom.btnStatusReverse.addEventListener('click', function () {
        if (selectedEdgeId !== null) {
            reverseEdge(selectedEdgeId);
        }
    });

    dom.btnClear.addEventListener('click', function () {
        closePopovers();
        closeContextMenu();
        if (cy.nodes().length === 0) return;

        invalidateSimulationIfRunning();
        clearSelection();
        editor.clearSubgraphSelection(true);
        cy.elements().remove();
        editor.resetNodeCounter();
        syncGraphUI();
        showToast('Lousa limpa.');
    });

    dom.btnExport.addEventListener('click', exportPng);

    dom.btnTheme.addEventListener('click', function () {
        const nextTheme = dom.body.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(nextTheme);
    });

    dom.btnHelp.addEventListener('click', function (e) {
        e.stopPropagation();
        const willOpen = dom.helpPopover.hidden;
        closePopovers();
        dom.helpPopover.hidden = !willOpen;
        dom.btnHelp.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        dom.btnHelp.classList.toggle('is-active', willOpen);
    });

    dom.btnCloseHelp.addEventListener('click', closePopovers);

    dom.btnToggleSidebar.addEventListener('click', openSidebar);
    dom.btnCloseSidebar.addEventListener('click', function () {
        closeAlgoPicker();
        closeSidebar();
    });

    // Seletor categorizado de algoritmos com busca e navegação por teclado
    dom.btnAlgoPicker.addEventListener('click', function (e) {
        e.stopPropagation();
        if (dom.algoPickerMenu.hidden) {
            openAlgoPicker();
        } else {
            closeAlgoPicker();
        }
    });

    dom.algoSearchInput.addEventListener('input', function () {
        renderAlgoPickerList(dom.algoSearchInput.value);
    });

    dom.algoSearchInput.addEventListener('keydown', function (e) {
        const options = Array.from(dom.algoPickerList.querySelectorAll('.algo-option'));
        if (e.key === 'Escape') {
            e.preventDefault();
            closeAlgoPicker();
            dom.btnAlgoPicker.focus();
            return;
        }
        if (e.key === 'ArrowDown' && options.length > 0) {
            e.preventDefault();
            algoPickerFocusedIndex = (algoPickerFocusedIndex + 1) % options.length;
            options.forEach((el, idx) => el.classList.toggle('is-focused', idx === algoPickerFocusedIndex));
            options[algoPickerFocusedIndex].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'ArrowUp' && options.length > 0) {
            e.preventDefault();
            algoPickerFocusedIndex = (algoPickerFocusedIndex - 1 + options.length) % options.length;
            options.forEach((el, idx) => el.classList.toggle('is-focused', idx === algoPickerFocusedIndex));
            options[algoPickerFocusedIndex].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter' && options.length > 0) {
            e.preventDefault();
            const target = options[algoPickerFocusedIndex >= 0 ? algoPickerFocusedIndex : 0];
            if (target) {
                selectAlgorithm(target.dataset.algo);
            }
        }
    });

    dom.algoPickerList.addEventListener('click', function (e) {
        const option = e.target.closest('.algo-option');
        if (option) {
            selectAlgorithm(option.dataset.algo);
        }
    });

    dom.btnRunAlgo.addEventListener('click', runSelectedAlgorithm);
    dom.btnResetColor.addEventListener('click', resetVisual);

    // Eventos do painel de Papéis (Grafo R)
    dom.rolePresetSelect.addEventListener('change', function () {
        const val = dom.rolePresetSelect.value;
        if (val) {
            loadRolePreset(val, false);
            dom.rolePresetSelect.value = '';
        }
    });

    dom.rolePalette.addEventListener('click', function (e) {
        const btn = e.target.closest('.role-chip');
        if (btn) {
            toggleRoleNode(btn.dataset.role);
        }
    });

    dom.roleBrushBar.addEventListener('click', function (e) {
        const btn = e.target.closest('.brush-chip');
        if (!btn) return;
        const val = btn.dataset.brush === 'none' ? null : btn.dataset.brush;
        setActiveBrush(val);
    });

    dom.chkRoleSurjective.addEventListener('change', function () {
        if (roleCheckActive) {
            runRoleVerification(true);
        }
    });

    dom.btnVerifyRoles.addEventListener('click', () => runRoleVerification(false));
    dom.btnClearRoleCheck.addEventListener('click', () => clearRoleVerification(false));

    dom.roleTableBody.addEventListener('click', function (e) {
        const tr = e.target.closest('tr[data-vertex]');
        if (!tr) return;
        const node = cy.$id(tr.dataset.vertex);
        if (!node.length) return;
        cy.nodes().removeClass('role-focus');
        node.addClass('role-focus');
        cy.animate({ center: { eles: node } }, { duration: 200 });
        setTimeout(() => node.removeClass('role-focus'), 1200);
    });

    dom.btnStepFirst.addEventListener('click', () => {
        stopAutoPlay();
        renderStep(0);
    });
    dom.btnStepPrev.addEventListener('click', () => {
        stopAutoPlay();
        renderStep(currentStep - 1);
    });
    dom.btnStepNext.addEventListener('click', () => {
        stopAutoPlay();
        renderStep(currentStep + 1);
    });
    dom.btnStepLast.addEventListener('click', () => {
        stopAutoPlay();
        renderStep(matrizEstado.length - 1);
    });
    dom.btnStepPlay.addEventListener('click', toggleAutoPlay);

    dom.btnPlaySpeed.addEventListener('click', function () {
        playSpeedIndex = (playSpeedIndex + 1) % PLAY_SPEEDS.length;
        dom.btnPlaySpeed.textContent = PLAY_SPEEDS[playSpeedIndex].label;
        if (playTimer !== null) {
            stopAutoPlay();
            toggleAutoPlay();
        }
    });

    dom.stepSlider.addEventListener('input', function () {
        stopAutoPlay();
        renderStep(Number(dom.stepSlider.value));
    });

    dom.btnZoomIn.addEventListener('click', () => {
        cy.zoom({
            level: Math.min(cy.maxZoom(), cy.zoom() * 1.2),
            renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 }
        });
    });

    dom.btnZoomOut.addEventListener('click', () => {
        cy.zoom({
            level: Math.max(cy.minZoom(), cy.zoom() / 1.2),
            renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 }
        });
    });

    dom.btnZoomFit.addEventListener('click', () => {
        if (cy.elements().length > 0) {
            cy.fit(cy.elements(), 96);
        } else {
            cy.zoom(1);
            cy.pan({ x: 0, y: 0 });
        }
        updateZoomLabel();
    });

    dom.toolRail.addEventListener('click', function (e) {
        const btn = e.target.closest('.tool-btn');
        if (btn && btn.dataset.tool) {
            setToolMode(btn.dataset.tool);
        }
    });

    dom.btnDeleteSubgraph.addEventListener('click', function () {
        const removed = editor.deleteSelectedSubgraph();
        if (removed > 0) {
            showToast(`${removed} ${removed === 1 ? 'vértice removido' : 'vértices removidos'}.`);
        }
    });

    dom.btnCancelSelection.addEventListener('click', function () {
        if (activeBrush !== null) {
            setActiveBrush(null);
        } else if (editor.getSelectedSubgraphIds().length > 0) {
            editor.clearSubgraphSelection(false);
        } else {
            clearSelection();
        }
    });

    // Fecha menus ao clicar fora
    document.addEventListener('click', function (e) {
        if (!e.target.closest('.dropdown-wrap') && !e.target.closest('#help-popover') && !e.target.closest('#btn-help')) {
            closePopovers();
        }
        if (!e.target.closest('#optionsNode') && !e.target.closest('#optionsEdge')) {
            if (performance.now() >= suppressContextCloseUntil) {
                closeContextMenu();
            }
        }
        if (!e.target.closest('#algo-picker')) {
            closeAlgoPicker();
        }
    });

    // Atalhos de teclado
    document.addEventListener('keydown', function (e) {
        if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
        if (e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;

        if (e.key === 'Escape') {
            if (activeBrush !== null) {
                setActiveBrush(null);
            }
            if (editor.getSelectedSubgraphIds().length > 0) {
                editor.clearSubgraphSelection(false);
            }
            if (currentToolMode !== 'edit') {
                setToolMode('edit');
            }
            closeAlgoPicker();
            clearSelection();
            closeContextMenu();
            closePopovers();
        } else if (e.key === 'ArrowRight' && matrizEstado.length > 0 && selectedAlgo !== 'ROLE') {
            e.preventDefault();
            stopAutoPlay();
            renderStep(currentStep + 1);
        } else if (e.key === 'ArrowLeft' && matrizEstado.length > 0) {
            e.preventDefault();
            stopAutoPlay();
            renderStep(currentStep - 1);
        } else if (e.key === ' ' && matrizEstado.length > 0) {
            e.preventDefault();
            toggleAutoPlay();
        }
    });

    // Inicialização
    try {
        const savedTheme = localStorage.getItem('sgd-theme');
        if (savedTheme === 'dark' || savedTheme === 'light') {
            applyTheme(savedTheme);
        }
    } catch (_) {
        // Ignora
    }

    updateAlgoPickerTrigger(selectedAlgo);
    loadRolePreset('k2', true);
    syncGraphUI();
    updateStatusBar();
    updateZoomLabel();
    renderStaticMath();
    window.addEventListener('load', renderStaticMath);
})();
