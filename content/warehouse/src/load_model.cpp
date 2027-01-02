#define _CRT_SECURE_NO_WARNINGS // Visual Studio warns about the way cgltf opens files
#include "load_model.h"
#include "fail.h"
#define CGLTF_IMPLEMENTATION
#include <cgltf.h>

Model loadModel(const char* path) {
    auto stop = [path](const char* reason) { fail(std::string("Cannot read ") + path + ": " + reason); };
    cgltf_options options{};
    cgltf_data* data = nullptr;
    const cgltf_result opened = cgltf_parse_file(&options, path, &data);
    if (opened == cgltf_result_file_not_found) stop("can't open the file");
    if (opened != cgltf_result_success) stop("this is not a glTF file");
    if (cgltf_load_buffers(&options, data, path) != cgltf_result_success || cgltf_validate(data) != cgltf_result_success) {
        stop("the file is damaged");
    }
    if (data->meshes_count == 0) stop("there is no mesh in the file");

    Model model;
    for (cgltf_size p = 0; p < data->meshes[0].primitives_count; p++) {
        const cgltf_primitive& part = data->meshes[0].primitives[p];
        const cgltf_accessor* position = cgltf_find_accessor(&part, cgltf_attribute_type_position, 0);
        const cgltf_accessor* normal = cgltf_find_accessor(&part, cgltf_attribute_type_normal, 0);
        const cgltf_accessor* uv = cgltf_find_accessor(&part, cgltf_attribute_type_texcoord, 0);
        if (part.type != cgltf_primitive_type_triangles || !part.indices) stop("the mesh must be made of triangles with an index buffer");
        if (!position || !normal || !uv) stop("every vertex needs a position, a normal and a texture coordinate");
        const uint32_t first = uint32_t(model.vertices.size());
        for (cgltf_size i = 0; i < position->count; i++) {
            ModelVertex vertex{};
            cgltf_accessor_read_float(position, i, vertex.position, 3);
            cgltf_accessor_read_float(normal, i, vertex.normal, 3);
            cgltf_accessor_read_float(uv, i, vertex.uv, 2);
            model.vertices.push_back(vertex);
        }
        for (cgltf_size i = 0; i < part.indices->count; i++) model.indices.push_back(first + uint32_t(cgltf_accessor_read_index(part.indices, i)));
    }
    cgltf_free(data);
    return model;
}
