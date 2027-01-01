conda create -n ai
conda activate ai
conda install -y -c conda-forge python=3.15 jupyterlab
conda install -y -c conda-forge graphviz
conda install -y -c conda-forge python-graphviz
conda install -y -c conda-forge numpy matplotlib seaborn
conda install -y -c conda-forge scikit-learn 
conda install -y -c conda-forge ipycanvas 
conda install -y -c conda-forge pandas scipy
conda install -y -c conda-forge autograd memory_profiler chess
conda install -y -c conda-forge pytorch torchvision
pip install ply
pip install regex
pip install mypy
pip install nb-mypy
pip install --upgrade mypy
pip install z3-solver
pip install nbimporter
pip install git+https://github.com/reclinarka/problem_visuals
pip install git+https://github.com/reclinarka/chess-problem-visuals
conda env config vars set PYTHONHASHSEED=0
conda activate ai



