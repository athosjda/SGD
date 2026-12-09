/* ==========================================================================
   SGD — Motor Determinístico de Algoritmos em Grafos (BFS & DFS)
   Suporta grafos não direcionados, dígrafos (direcionados), laços e pesos.
   Cada passo gera um snapshot completo e imutável para navegação livre
   entre Ant e Prox sem perda ou conflito de cores.
   ========================================================================== */

let matrizEstado = [];

function cloneObj(obj) {
    return Object.assign({}, obj);
}

function formatEdgeRef(u, v, isDirected) {
    return isDirected ? `$(${u} \\to ${v})$` : `$(${u}, ${v})$`;
}

function formatWeightSuffix(edgeId, options) {
    if (!options || !options.isWeighted || !edgeId || typeof options.getEdgeWeight !== 'function') {
        return '';
    }
    const w = options.getEdgeWeight(edgeId);
    if (w === undefined || w === null) return '';
    return ` ($w = ${w}$)`;
}

/**
 * Executa Busca em Largura (BFS) e retorna a lista completa de snapshots.
 */
function executarBFS(adj, nodeIds, startId, findEdgeId, options) {
    const opts = options || {};
    const isDirected = Boolean(opts.isDirected);
    const edgeWord = isDirected ? 'arco' : 'aresta';

    const snapshots = [];
    const cor = {};
    const pi = {};
    const d = {};
    const edgeStates = {};
    const queue = [];

    nodeIds.forEach((id) => {
        cor[id] = 'Branco';
        pi[id] = null;
        d[id] = null;
    });

    const pushSnapshot = (description, activeNode, changedNodes, activeEdge) => {
        snapshots.push({
            algorithm: 'BFS',
            stepIndex: snapshots.length,
            nodeIds: nodeIds.slice(),
            cor: cloneObj(cor),
            pi: cloneObj(pi),
            d: cloneObj(d),
            f: null,
            queueOrStack: queue.slice(),
            activeNode: activeNode !== undefined ? activeNode : null,
            changedNodes: changedNodes ? changedNodes.slice() : [],
            edgeStates: cloneObj(edgeStates),
            activeEdge: activeEdge || null,
            description: description
        });
    };

    pushSnapshot(
        'Estado inicial: todos os nós começam Brancos (não visitados) com $d[v] = \\infty$ e $\\pi[v] = \\varnothing$.',
        null,
        [],
        null
    );

    cor[startId] = 'Cinza';
    d[startId] = 0;
    queue.push(startId);

    pushSnapshot(
        `Nó inicial \`${startId}\` descoberto (Cinza) com $d[${startId}] = 0$ e inserido na fila.`,
        startId,
        [startId],
        null
    );

    while (queue.length > 0) {
        const v = queue[0];
        const neighbors = adj[v] || [];

        neighbors.forEach((w) => {
            const edgeId = findEdgeId(v, w);
            const wSuffix = formatWeightSuffix(edgeId, opts);
            const eRef = formatEdgeRef(v, w, isDirected);

            if (cor[w] === 'Branco') {
                if (edgeId) {
                    edgeStates[edgeId] = 'tree';
                }
                cor[w] = 'Cinza';
                pi[w] = v;
                d[w] = d[v] + 1;
                queue.push(w);

                pushSnapshot(
                    `Explorando \`${v}\`: vizinho \`${w}\` descoberto via ${edgeWord} ${eRef}${wSuffix} com $\\pi[${w}] = ${v}$ e $d[${w}] = ${d[w]}$.`,
                    w,
                    [w],
                    edgeId
                );
            } else if (edgeId && !edgeStates[edgeId]) {
                if (w === v) {
                    edgeStates[edgeId] = 'cycle';
                    pushSnapshot(
                        `Explorando \`${v}\`: laço ${eRef}${wSuffix} detectado (ciclo de comprimento 1).`,
                        v,
                        [],
                        edgeId
                    );
                } else if (cor[w] === 'Cinza' && (isDirected || pi[v] !== w)) {
                    edgeStates[edgeId] = 'cycle';
                    pushSnapshot(
                        `Explorando \`${v}\`: vizinho \`${w}\` já está na fila (Cinza) — ${edgeWord} ${eRef}${wSuffix} forma ciclo/cruzamento.`,
                        v,
                        [],
                        edgeId
                    );
                } else if (isDirected && cor[w] === 'Preto') {
                    edgeStates[edgeId] = 'cross';
                    pushSnapshot(
                        `Explorando \`${v}\`: arco ${eRef}${wSuffix} aponta para \`${w}\` já finalizado (Preto).`,
                        v,
                        [],
                        edgeId
                    );
                }
            }
        });

        cor[v] = 'Preto';
        queue.shift();

        pushSnapshot(
            `Todos os ${isDirected ? 'arcos de saída' : 'vizinhos'} de \`${v}\` foram verificados. Nó \`${v}\` finalizado (Preto) e removido da fila.`,
            v,
            [v],
            null
        );
    }

    const unvisited = nodeIds.filter((id) => cor[id] === 'Branco');
    if (unvisited.length > 0) {
        pushSnapshot(
            `BFS concluído! Nós não alcançáveis a partir de \`${startId}\`: ${unvisited.join(', ')} ($d[v] = \\infty$).`,
            null,
            [],
            null
        );
    } else {
        pushSnapshot(
            `BFS concluído a partir de \`${startId}\`! Todos os $|V| = ${nodeIds.length}$ nós foram visitados.`,
            null,
            [],
            null
        );
    }

    return snapshots;
}

/**
 * Executa Busca em Profundidade (DFS) e retorna a lista completa de snapshots.
 */
function executarDFS(adj, nodeIds, startId, findEdgeId, options) {
    const opts = options || {};
    const isDirected = Boolean(opts.isDirected);
    const edgeWord = isDirected ? 'arco' : 'aresta';

    const snapshots = [];
    const cor = {};
    const pi = {};
    const d = {};
    const f = {};
    const edgeStates = {};
    const callStack = [];
    let tempo = 0;

    nodeIds.forEach((id) => {
        cor[id] = 'Branco';
        pi[id] = null;
        d[id] = null;
        f[id] = null;
    });

    const pushSnapshot = (description, activeNode, changedNodes, activeEdge) => {
        snapshots.push({
            algorithm: 'DFS',
            stepIndex: snapshots.length,
            nodeIds: nodeIds.slice(),
            cor: cloneObj(cor),
            pi: cloneObj(pi),
            d: cloneObj(d),
            f: cloneObj(f),
            queueOrStack: callStack.slice(),
            activeNode: activeNode !== undefined ? activeNode : null,
            changedNodes: changedNodes ? changedNodes.slice() : [],
            edgeStates: cloneObj(edgeStates),
            activeEdge: activeEdge || null,
            description: description
        });
    };

    pushSnapshot(
        'Estado inicial: todos os nós começam Brancos com tempos $d[v]$ e $f[v]$ indefinidos.',
        null,
        [],
        null
    );

    function visitar(v, parent, incomingEdgeId) {
        tempo += 1;
        d[v] = tempo;
        cor[v] = 'Cinza';
        callStack.push(v);

        if (parent === null) {
            pushSnapshot(
                `Iniciando DFS no nó \`${v}\` (Cinza) no instante $d[${v}] = ${tempo}$.`,
                v,
                [v],
                null
            );
        } else {
            const wSuffix = formatWeightSuffix(incomingEdgeId, opts);
            pushSnapshot(
                `Descendo de \`${parent}\` para \`${v}\`${wSuffix} (Cinza): $\\pi[${v}] = ${parent}$ e $d[${v}] = ${tempo}$.`,
                v,
                [v],
                incomingEdgeId
            );
        }

        const neighbors = adj[v] || [];
        neighbors.forEach((w) => {
            const edgeId = findEdgeId(v, w);
            const wSuffix = formatWeightSuffix(edgeId, opts);
            const eRef = formatEdgeRef(v, w, isDirected);

            if (cor[w] === 'Branco') {
                if (edgeId) {
                    edgeStates[edgeId] = 'tree';
                }
                pi[w] = v;
                visitar(w, v, edgeId);
            } else if (edgeId && !edgeStates[edgeId]) {
                if (cor[w] === 'Cinza' && (isDirected || w !== parent)) {
                    edgeStates[edgeId] = 'cycle';
                    const loopMsg = w === v
                        ? `Nó \`${v}\` possui laço ${eRef}${wSuffix} — ${edgeWord} de retorno (ciclo de comprimento 1).`
                        : `Nó \`${v}\` encontrou ancestral \`${w}\` ativo (Cinza) — ${edgeWord} ${eRef}${wSuffix} é de retorno (ciclo).`;
                    pushSnapshot(
                        loopMsg,
                        v,
                        [],
                        edgeId
                    );
                } else if (isDirected && cor[w] === 'Preto') {
                    edgeStates[edgeId] = 'cross';
                    const kind = d[v] < d[w] ? 'avanço' : 'cruzamento';
                    pushSnapshot(
                        `Nó \`${v}\` visitou \`${w}\` já finalizado (Preto) — arco ${eRef}${wSuffix} é de ${kind}.`,
                        v,
                        [],
                        edgeId
                    );
                }
            }
        });

        cor[v] = 'Preto';
        tempo += 1;
        f[v] = tempo;
        callStack.pop();

        pushSnapshot(
            `Nó \`${v}\` finalizado (Preto) em $f[${v}] = ${tempo}$. Retornando na pilha de chamadas.`,
            v,
            [v],
            null
        );
    }

    visitar(startId, null, null);

    // Visita componentes desconexos / não alcançáveis restantes
    nodeIds.forEach((id) => {
        if (cor[id] === 'Branco') {
            visitar(id, null, null);
        }
    });

    pushSnapshot(
        `DFS concluído! Todos os $|V| = ${nodeIds.length}$ nós foram explorados ($t_{\\text{total}} = ${tempo}$).`,
        null,
        [],
        null
    );

    return snapshots;
}

/**
 * Verificador polinomial de Atribuição de Papéis (Role Assignment).
 * Verifica se p: V_G -> V_R satisfaz p(N_G(v)) = N_R(p(v)) para todo v in V_G
 * (e opcionalmente sobrejetividade p(V_G) = V_R).
 * Complexidade: O(|V_G| + |E_G| + |V_R| + |E_R|).
 */
function verificarAtribuicaoPapeis(graphData, roleData, options) {
    const opts = options || {};
    const requireSurjective = opts.requireSurjective !== false;

    const nodeIds = graphData.nodeIds || [];
    const colors = graphData.colors || {};
    const adjG = graphData.adj || {};
    const edgesG = graphData.edges || [];

    const roleIds = roleData.roleIds || [];
    const adjR = roleData.adj || {};

    const roleSet = new Set(roleIds);
    const roleOrder = new Map(roleIds.map((r, i) => [r, i]));
    const sortRoles = (arr) => arr.slice().sort((a, b) => {
        const ia = roleOrder.has(a) ? roleOrder.get(a) : 99;
        const ib = roleOrder.has(b) ? roleOrder.get(b) : 99;
        return ia - ib || String(a).localeCompare(String(b));
    });

    const usedRoles = new Set();
    const rows = [];
    let validCount = 0;
    let invalidCount = 0;

    nodeIds.forEach((v) => {
        const pv = colors[v] || 'default';
        const inRoleGraph = roleSet.has(pv);
        if (inRoleGraph) {
            usedRoles.add(pv);
        }

        const observedSet = new Set();
        const neighbors = adjG[v] || [];
        neighbors.forEach((u) => {
            observedSet.add(colors[u] || 'default');
        });

        const expectedSet = new Set(inRoleGraph ? (adjR[pv] || []) : []);

        const observed = sortRoles(Array.from(observedSet));
        const expected = sortRoles(Array.from(expectedSet));
        const forbidden = observed.filter((c) => !expectedSet.has(c));
        const missing = expected.filter((c) => !observedSet.has(c));

        const valid = inRoleGraph && forbidden.length === 0 && missing.length === 0;
        if (valid) validCount++;
        else invalidCount++;

        rows.push({
            vertex: v,
            role: pv,
            inRoleGraph: inRoleGraph,
            observed: observed,
            expected: expected,
            forbidden: forbidden,
            missing: missing,
            valid: valid
        });
    });

    // Identifica arestas/arcos em G que violam o homomorfismo ({p(u), p(v)} ∉ E_R)
    const forbiddenEdgeIds = [];
    edgesG.forEach((e) => {
        const ps = colors[e.source] || 'default';
        const pt = colors[e.target] || 'default';
        const allowedFromS = roleSet.has(ps) && (adjR[ps] || []).includes(pt);
        if (!roleSet.has(ps) || !roleSet.has(pt) || !allowedFromS) {
            forbiddenEdgeIds.push(e.id);
        }
    });

    const unusedRoles = roleIds.filter((r) => !usedRoles.has(r));
    const isLocallyValid = invalidCount === 0;
    const isSurjective = unusedRoles.length === 0;
    const isValid = nodeIds.length > 0 && roleIds.length > 0 && isLocallyValid && (!requireSurjective || isSurjective);

    return {
        isValid: isValid,
        isLocallyValid: isLocallyValid,
        isSurjective: isSurjective,
        requireSurjective: requireSurjective,
        unusedRoles: unusedRoles,
        forbiddenEdgeIds: forbiddenEdgeIds,
        rows: rows,
        validCount: validCount,
        invalidCount: invalidCount
    };
}

