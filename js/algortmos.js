/* ==========================================================================
   SGD — Motor Determinístico de Algoritmos em Grafos (BFS & DFS)
   Cada passo gera um snapshot completo e imutável para navegação livre
   entre Ant e Prox sem perda ou conflito de cores.
   ========================================================================== */

let matrizEstado = [];

function cloneObj(obj) {
    return Object.assign({}, obj);
}

/**
 * Executa Busca em Largura (BFS) e retorna a lista completa de snapshots.
 */
function executarBFS(adj, nodeIds, startId, findEdgeId) {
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

            if (cor[w] === 'Branco') {
                if (edgeId) {
                    edgeStates[edgeId] = 'tree';
                }
                cor[w] = 'Cinza';
                pi[w] = v;
                d[w] = d[v] + 1;
                queue.push(w);

                pushSnapshot(
                    `Explorando \`${v}\`: vizinho \`${w}\` descoberto (Cinza) com $\\pi[${w}] = ${v}$ e $d[${w}] = ${d[w]}$.`,
                    w,
                    [w],
                    edgeId
                );
            } else if (cor[w] === 'Cinza' && pi[v] !== w && edgeId && !edgeStates[edgeId]) {
                edgeStates[edgeId] = 'cycle';
                const loopMsg = w === v
                    ? `Explorando \`${v}\`: laço $(${v}, ${v})$ detectado (ciclo de comprimento 1).`
                    : `Explorando \`${v}\`: vizinho \`${w}\` já está na fila (Cinza) — aresta $(${v}, ${w})$ forma ciclo/cruzamento.`;
                pushSnapshot(
                    loopMsg,
                    v,
                    [],
                    edgeId
                );
            }
        });

        cor[v] = 'Preto';
        queue.shift();

        pushSnapshot(
            `Todos os vizinhos de \`${v}\` foram verificados. Nó \`${v}\` finalizado (Preto) e removido da fila.`,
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
function executarDFS(adj, nodeIds, startId, findEdgeId) {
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
            pushSnapshot(
                `Descendo de \`${parent}\` para \`${v}\` (Cinza): $\\pi[${v}] = ${parent}$ e $d[${v}] = ${tempo}$.`,
                v,
                [v],
                incomingEdgeId
            );
        }

        const neighbors = adj[v] || [];
        neighbors.forEach((w) => {
            const edgeId = findEdgeId(v, w);

            if (cor[w] === 'Branco') {
                if (edgeId) {
                    edgeStates[edgeId] = 'tree';
                }
                pi[w] = v;
                visitar(w, v, edgeId);
            } else if (w !== parent && cor[w] === 'Cinza' && edgeId && !edgeStates[edgeId]) {
                edgeStates[edgeId] = 'cycle';
                const loopMsg = w === v
                    ? `Nó \`${v}\` possui laço $(${v}, ${v})$ — aresta de retorno (ciclo de comprimento 1).`
                    : `Nó \`${v}\` encontrou ancestral \`${w}\` ativo (Cinza) — aresta $(${v}, ${w})$ é de retorno (ciclo).`;
                pushSnapshot(
                    loopMsg,
                    v,
                    [],
                    edgeId
                );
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

    // Visita componentes desconexos restantes (corrigindo o antigo bug cor[i] == 0)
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
