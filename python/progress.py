"""Progress from Docker's layer messages and completed Hostman stages."""
import re
import time

STAGES = {
    'install': [('Checking Docker', 4), ('Pulling image', 76), ('Configuring service', 7),
                ('Creating container', 12), ('Checking container', 1)],
    'delete': [('Checking container', 5), ('Stopping service', 70), ('Removing container', 25)],
    'restart': [('Checking container', 5), ('Restarting service', 95)],
    'stop': [('Checking container', 5), ('Stopping service', 95)],
    'start': [('Checking container', 5), ('Starting service', 95)],
}


class Progress:
    def __init__(self, action, emit, clock=time.monotonic):
        self.stages = STAGES[action]
        self.emit = emit
        self.clock = clock
        self.started = clock()
        self.index = 0
        self.layers = {}
        self.last = 0
        self.update()

    def update(self, fraction=None, detail=''):
        label, weight = self.stages[self.index]
        prior = sum(n for _, n in self.stages[:self.index])
        # Docker can announce additional layers after the first few have started.
        self.last = max(self.last, prior + weight * (fraction or 0))
        elapsed = self.clock() - self.started
        eta = None
        if self.last >= 100:
            eta = 0
        elif elapsed >= 0.4 and self.last > 5:
            eta = max(1, round(elapsed * (100 - self.last) / self.last))
        self.emit(dict(label=label, step=self.index+1, steps=len(self.stages), detail=detail,
                       current=None if fraction is None else round(fraction*100),
                       overall=round(self.last, 1), eta=eta))

    def advance(self):
        self.update(1)
        if self.index+1 < len(self.stages):
            self.index += 1
            self.update()

    def layer(self, line):
        match = re.match(r'^([0-9a-f]{6,64}):\s+(.*)', line.strip())
        if not match:
            return
        layer, status = match.groups()
        if status.startswith(('Already exists', 'Pull complete')):
            value = 1
        elif status.startswith(('Download complete', 'Extracting', 'Verifying Checksum')):
            value = 0.6
        elif status.startswith(('Pulling fs layer', 'Waiting', 'Downloading')):
            value = 0
        else:
            return
        self.layers[layer] = max(self.layers.get(layer, 0), value)
        count = len(self.layers)
        complete = sum(part == 1 for part in self.layers.values())
        self.update(min(.99, sum(self.layers.values()) / count), f'{complete} of {count} layers ready')
