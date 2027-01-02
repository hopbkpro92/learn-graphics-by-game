    output.normal = input.modelX.xyz / dot(input.modelX.xyz, input.modelX.xyz) * input.normal.x
                  + input.modelY.xyz / dot(input.modelY.xyz, input.modelY.xyz) * input.normal.y
                  + input.modelZ.xyz / dot(input.modelZ.xyz, input.modelZ.xyz) * input.normal.z;
