package com.example.amoledgallery.cloud

/**
 * Metadata-only representation of a Noodlebin archive node.
 *
 * The source contract is the node object in index.json. Note HTML and uploaded file bytes remain
 * separate private R2 objects; this model never embeds their contents. [position] is the D1
 * sibling-order column derived from each parent's relative order in index.json.
 */
enum class CloudNodeKind(val wireValue: String) {
    NOTE("note"),
    FOLDER("folder"),
    FILE("file")
}

data class CloudNode(
    val id: String,
    val parentId: String?,
    val kind: CloudNodeKind,
    val title: String,
    val bookmarked: Boolean = false,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val importedAt: String? = null,
    val deletedAt: String? = null,
    val mimeType: String? = null,
    val sizeBytes: Long? = null,
    val fileName: String? = null,
    val extension: String? = null,
    val position: Long = 0L
)
