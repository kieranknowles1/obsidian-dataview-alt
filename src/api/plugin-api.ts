/** The general, externally accessible plugin API (available at `app.plugins.plugins.dataview.api` or as global `DataviewAPI`). */

import { App, Component, MarkdownPostProcessorContext } from "obsidian";
import { FullIndex } from "data-index/index";
import { Grouping, Literal, Values, Widgets } from "data-model/value";
import { renderCodeBlock, renderErrorPre } from "ui/render";
import {
    IdentifierMeaning,
} from "query/engine";
import { DataviewSettings } from "settings";
import { SListItem } from "data-model/serialized/markdown";
import { createTaskView } from "ui/views/task-view";
import { createListView } from "ui/views/list-view";
import { createTableView } from "ui/views/table-view";
import { parseQuery } from "query/parse";
import { tryOrPropagate } from "util/normalize";
import { Query } from "query/query";

/** Global API for accessing the Dataview API, executing dataview queries, and  */
export class DataviewApi {
    /** Value utility functions for comparisons and type-checking. */
    public value = Values;
    /** Widget utility functions for creating built-in widgets. */
    public widget = Widgets;

    public constructor(
        public app: App,
        public index: FullIndex,
        public settings: DataviewSettings,
    ) {
    }

    /**
     * Execute the given query, rendering results into the given container using the components lifecycle.
     * Your component should be a *real* component which calls onload() on it's child components at some point,
     * or a MarkdownPostProcessorContext!
     *
     * Note that views made in this way are live updating and will automatically clean themselves up when
     * the component is unloaded or the container is removed.
     */
    public async execute(
        source: string,
        container: HTMLElement,
        component: Component | MarkdownPostProcessorContext,
        filePath: string
    ) {
        if (isDataviewDisabled(filePath)) {
            renderCodeBlock(container, source);
            return;
        }

        let maybeQuery = tryOrPropagate(() => parseQuery(source));

        // In case of parse error, just render the error.
        if (!maybeQuery.successful) {
            renderErrorPre(container, "Dataview: " + maybeQuery.error);
            return;
        }

        let query = maybeQuery.value;
        let init = { app: this.app, settings: this.settings, index: this.index, container };
        let childComponent;
        switch (query.header.type) {
            case "task":
                childComponent = createTaskView(init, query as Query, filePath);
                component.addChild(childComponent);
                break;
            case "list":
                childComponent = createListView(init, query as Query, filePath);
                component.addChild(childComponent);

                break;
            case "table":
                childComponent = createTableView(init, query as Query, filePath);

                component.addChild(childComponent);
                break;
        }
        childComponent.load();
    }
}

/** The result of executing a table query. */
export type TableResult = { type: "table"; headers: string[]; values: Literal[][]; idMeaning: IdentifierMeaning };
/** The result of executing a list query. */
export type ListResult = { type: "list"; values: Literal[]; primaryMeaning: IdentifierMeaning };
/** The result of executing a task query. */
export type TaskResult = { type: "task"; values: Grouping<SListItem> };

/** The result of executing a query of some sort. */
export type QueryResult = TableResult | ListResult | TaskResult;

/** Settings when querying the dataview API. */
export type QueryApiSettings = {
    /** If present, then this forces queries to include/exclude the implicit id field (such as with `WITHOUT ID`). */
    forceId?: boolean;
};

/** Determines if source-path has a `?no-dataview` annotation that disables dataview. */
export function isDataviewDisabled(sourcePath: string): boolean {
    if (!sourcePath) return false;

    let questionLocation = sourcePath.lastIndexOf("?");
    if (questionLocation == -1) return false;

    return sourcePath.substring(questionLocation).contains("no-dataview");
}
