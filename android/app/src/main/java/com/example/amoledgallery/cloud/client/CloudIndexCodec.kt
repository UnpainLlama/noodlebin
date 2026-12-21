package com.example.amoledgallery.cloud.client

import com.example.amoledgallery.cloud.CloudNode
import com.example.amoledgallery.cloud.CloudNodeKind
import org.json.JSONArray
import org.json.JSONObject

/** v1 compact-index codec. The list order is the wire sibling order; position is never serialized. */
internal object CloudIndexCodec {
    private val nodeIdPattern = Regex("^[a-z0-9]{8,16}$")
    private val revisionPattern = Regex("^[0-9a-f]{32}$")

    fun decode(indexJson: String): List<CloudNode> {
        val root = JSONObject(indexJson)
        require(root.optInt("v", -1) == 1) { "Unsupported archive index version." }
        val array = root.getJSONArray("nodes")
        val nodes = ArrayList<CloudNode>(array.length())
        val ids = HashSet<String>(array.length())
        val siblingPositions = HashMap<String?, Long>()

        for (index in 0 until array.length()) {
            val item = array.getJSONObject(index)
            val id = item.getString("id")
            require(nodeIdPattern.matches(id)) { "Archive contains an invalid node ID." }
            require(ids.add(id)) { "Archive contains duplicate node IDs." }

            val parentId = if (!item.has("p") || item.isNull("p")) null else item.getString("p")
            if (parentId != null) require(nodeIdPattern.matches(parentId)) {
                "Archive contains an invalid parent ID."
            }

            val kind = CloudNodeKind.entries.firstOrNull { it.wireValue == item.getString("k") }
                ?: throw IllegalArgumentException("Archive contains an unsupported node kind.")
            val title = item.getString("t")
            val bookmarkValue = if (item.has("s") && !item.isNull("s")) item.getInt("s") else 0
            require(bookmarkValue == 0 || bookmarkValue == 1) { "Archive contains an invalid bookmark flag." }

            val sizeBytes = if (item.has("z") && !item.isNull("z")) item.getLong("z") else null
            require(sizeBytes == null || sizeBytes >= 0L) { "Archive contains a negative file size." }

            val position = siblingPositions[parentId] ?: 0L
            siblingPositions[parentId] = position + 1L

            nodes += CloudNode(
                id = id,
                parentId = parentId,
                kind = kind,
                title = title,
                bookmarked = bookmarkValue == 1,
                createdAt = optionalString(item, "c"),
                updatedAt = optionalString(item, "u"),
                importedAt = optionalString(item, "i"),
                deletedAt = optionalString(item, "d"),
                mimeType = optionalString(item, "m"),
                sizeBytes = sizeBytes,
                fileName = optionalString(item, "f"),
                extension = optionalString(item, "x"),
                position = position
            )
        }
        validateHierarchy(nodes)
        return nodes
    }

    fun encode(nodes: List<CloudNode>): String {
        validateHierarchy(nodes)
        val array = JSONArray()
        nodes.forEach { node ->
            require(nodeIdPattern.matches(node.id)) { "Invalid Noodlebin node ID." }
            val item = JSONObject()
                .put("id", node.id)
                .put("p", node.parentId ?: JSONObject.NULL)
                .put("k", node.kind.wireValue)
                .put("t", node.title)

            if (node.bookmarked) item.put("s", 1)
            node.createdAt?.let { item.put("c", it) }
            node.updatedAt?.let { item.put("u", it) }
            node.importedAt?.let { item.put("i", it) }
            node.deletedAt?.let { item.put("d", it) }
            node.mimeType?.let { item.put("m", it) }
            node.sizeBytes?.let {
                require(it >= 0L) { "File size cannot be negative." }
                item.put("z", it)
            }
            node.fileName?.let { item.put("f", it) }
            node.extension?.let { item.put("x", it) }
            array.put(item)
        }
        return JSONObject().put("v", 1).put("nodes", array).toString()
    }

    fun requireRevision(value: String?): String {
        require(value != null && revisionPattern.matches(value)) {
            "The server did not return a valid X-Rev revision."
        }
        return value
    }

    private fun optionalString(item: JSONObject, key: String): String? =
        if (!item.has(key) || item.isNull(key)) null else item.getString(key)

    private fun validateHierarchy(nodes: List<CloudNode>) {
        val byId = nodes.associateBy { it.id }
        require(byId.size == nodes.size) { "Archive contains duplicate node IDs." }
        nodes.forEach { node ->
            require(nodeIdPattern.matches(node.id)) { "Invalid Noodlebin node ID." }
            val parentId = node.parentId ?: return@forEach
            require(nodeIdPattern.matches(parentId)) { "Invalid Noodlebin parent ID." }
            val parent = byId[parentId] ?: throw IllegalArgumentException("Archive contains a missing parent.")
            require(parent.kind == CloudNodeKind.FOLDER) { "Only folders can contain archive nodes." }
        }

        val completed = HashSet<String>()
        nodes.forEach { node ->
            val visiting = HashSet<String>()
            var cursor: CloudNode? = node
            while (cursor != null) {
                require(visiting.add(cursor.id) || cursor.id in completed) {
                    "Archive contains a parent cycle."
                }
                if (cursor.id in completed) break
                cursor = cursor.parentId?.let(byId::get)
            }
            completed.addAll(visiting)
        }
    }
}
